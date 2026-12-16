import test from 'node:test';
import assert from 'node:assert/strict';
import { createUploadBody } from '../../src/adapters/inputs/http/validators/media.validator.js';
import { toApiMedia } from '../../src/application/mappers/media.mapper.js';

// The mapper takes the URL builder rather than importing it, so this test needs no
// bucket, no credentials and no storage adapter at all.
const serialiseMedia = (row) => toApiMedia(row, { publicUrl: (path) => `https://cdn.test/${path}` });
import { IMAGE_TYPES, VIDEO_TYPES } from '../../src/domain/constants/media.js';

test('the content-type list is an allow-list', () => {
  for (const contentType of [...IMAGE_TYPES, ...VIDEO_TYPES]) {
    const result = createUploadBody.safeParse({ kind: 'post', contentType, sizeBytes: 1024 });
    assert.equal(result.success, true, `${contentType} is allowed`);
  }

  // A bucket that accepts text/html behind a CDN is a stored-XSS host.
  for (const contentType of ['text/html', 'application/octet-stream', 'image/svg+xml', 'application/pdf']) {
    const result = createUploadBody.safeParse({ kind: 'post', contentType, sizeBytes: 1024 });
    assert.equal(result.success, false, `${contentType} is refused`);
  }
});

test('an avatar cannot be a video', () => {
  const avatar = createUploadBody.safeParse({ kind: 'avatar', contentType: 'video/mp4', sizeBytes: 1024 });
  assert.equal(avatar.success, false);

  const post = createUploadBody.safeParse({ kind: 'post', contentType: 'video/mp4', sizeBytes: 1024 });
  assert.equal(post.success, true);
});

test('size limits differ by image and video, and are reported in MB', () => {
  const bigImage = createUploadBody.safeParse({ kind: 'post', contentType: 'image/jpeg', sizeBytes: 50 * 1024 * 1024 });
  assert.equal(bigImage.success, false);
  assert.match(bigImage.error.issues[0].message, /10 MB/);

  const sameSizeVideo = createUploadBody.safeParse({ kind: 'post', contentType: 'video/mp4', sizeBytes: 50 * 1024 * 1024 });
  assert.equal(sameSizeVideo.success, true, 'a 50 MB video is under the video limit');
});

test('a pending asset has no url, so a client cannot render a file that has not landed', () => {
  const pending = serialiseMedia({
    id: 'a', kind: 'post', object_path: 'post/x.jpg', content_type: 'image/jpeg',
    size_bytes: 10, status: 'pending', created_at: new Date(),
  });
  assert.equal(pending.url, null);

  const committed = serialiseMedia({
    id: 'a', kind: 'post', object_path: 'post/x.jpg', content_type: 'image/jpeg',
    size_bytes: 10, actual_bytes: 12, status: 'committed', created_at: new Date(),
  });
  assert.ok(committed.url);
  assert.equal(committed.sizeBytes, 12, 'the real size wins over the declared one');
});

test('isVideo is derived from the content type, not trusted from the client', () => {
  const video = serialiseMedia({ id: 'a', kind: 'post', object_path: 'p.mp4', content_type: 'video/mp4', size_bytes: 1, status: 'committed' });
  assert.equal(video.isVideo, true);
});
