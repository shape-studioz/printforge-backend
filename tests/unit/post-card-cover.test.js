import test from 'node:test';
import assert from 'node:assert/strict';
import { toApiPostCard, toApiFix } from '../../src/application/mappers/post.mapper.js';

const publicUrl = (path) => `https://cdn.test/${path}`;

const row = (extra = {}) => ({
  id: 'p1',
  type: 'showcase',
  title: 'Benchy',
  body: 'First print',
  status: 'open',
  author_id: 'u1',
  author_display_name: 'Maker',
  author_username: 'maker',
  created_at: '2026-12-22T13:34:52.654Z',
  ...extra,
});

test('a card carries its first photo as the cover', () => {
  const card = toApiPostCard(
    row({ cover_object_path: 'post/2026/12/22/u1/a.jpg', cover_content_type: 'image/jpeg' }),
    { publicUrl },
  );
  assert.deepEqual(card.cover, {
    url: 'https://cdn.test/post/2026/12/22/u1/a.jpg',
    contentType: 'image/jpeg',
    isVideo: false,
  });
});

test('a video cover says it is a video, so the client grabs a frame', () => {
  const card = toApiPostCard(row({ cover_object_path: 'post/v.mp4', cover_content_type: 'video/mp4' }), { publicUrl });
  assert.equal(card.cover.isVideo, true);
});

test('a post with no media has a null cover', () => {
  assert.equal(toApiPostCard(row(), { publicUrl }).cover, null);
});

test('without a URL builder the cover is null rather than a broken url', () => {
  const card = toApiPostCard(row({ cover_object_path: 'post/a.jpg', cover_content_type: 'image/jpeg' }));
  assert.equal(card.cover, null);
});

test('a fix card passes the URL builder through to its post', () => {
  const fix = toApiFix(row({ cover_object_path: 'post/a.jpg', cover_content_type: 'image/png' }), { publicUrl });
  assert.equal(fix.post.cover.url, 'https://cdn.test/post/a.jpg');
});
