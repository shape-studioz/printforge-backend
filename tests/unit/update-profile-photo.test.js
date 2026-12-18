import test from 'node:test';
import assert from 'node:assert/strict';
import { makeUpdateProfile } from '../../src/application/use-cases/profile/update-profile.js';

/**
 * A profile photo used to be saved as an id nothing ever turned into a URL: upload,
 * commit and PATCH all answered 200, and `/me` still came back with `photoUrl: null`.
 * These pin the fix — the URL is resolved where the id is set — and the guards on it.
 */

const ME = '11111111-1111-4111-8111-111111111111';
const SOMEONE_ELSE = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';

function harness({ asset, attachable = true } = {}) {
  const saved = [];
  const attached = [];
  const useCase = makeUpdateProfile({
    userRepository: {
      isUsernameTaken: async () => false,
      updateProfile: async (userId, fields) => {
        saved.push(fields);
        return { id: userId, email: 'me@example.com', display_name: 'Me', photo_url: fields.photoUrl ?? null };
      },
    },
    auditRepository: { record: async () => {} },
    mediaRepository: {
      findById: async (id) => (asset && asset.id === id ? asset : null),
      attachToEntity: async (args) => {
        attached.push(args);
        return attachable ? [asset] : [];
      },
    },
    storage: { publicUrl: (path) => `https://cdn.test/${path}` },
  });
  return { useCase, saved, attached };
}

const avatar = (overrides = {}) => ({
  id: PHOTO,
  owner_id: ME,
  kind: 'avatar',
  status: 'committed',
  object_path: 'avatars/me/face.png',
  ...overrides,
});

test('a committed avatar becomes the profile photo URL', async () => {
  const { useCase, saved, attached } = harness({ asset: avatar() });

  await useCase({ userId: ME, fields: { photoMediaId: PHOTO } });

  assert.equal(saved[0].photoUrl, 'https://cdn.test/avatars/me/face.png');
  assert.equal(saved[0].photoMediaId, PHOTO);
  assert.deepEqual(attached[0], { ids: [PHOTO], ownerId: ME, entityType: 'user', entityId: ME });
});

test('null removes the photo, url and id together', async () => {
  const { useCase, saved } = harness();
  await useCase({ userId: ME, fields: { photoMediaId: null } });
  assert.equal(saved[0].photoUrl, null);
  assert.equal(saved[0].photoMediaId, null);
});

test('a patch without a photo leaves the photo alone', async () => {
  const { useCase, saved } = harness();
  await useCase({ userId: ME, fields: { bio: 'Prints things.' } });
  assert.equal('photoUrl' in saved[0], false);
  assert.equal('photoMediaId' in saved[0], false);
});

for (const [why, asset] of [
  ["someone else's upload", avatar({ owner_id: SOMEONE_ELSE })],
  ['an upload not yet committed', avatar({ status: 'pending' })],
  ["a post photo rather than an avatar", avatar({ kind: 'post' })],
]) {
  test(`refuses ${why}`, async () => {
    const { useCase, saved } = harness({ asset });
    await assert.rejects(useCase({ userId: ME, fields: { photoMediaId: PHOTO } }), { code: 'MEDIA_NOT_ATTACHABLE' });
    assert.equal(saved.length, 0, 'nothing is written');
  });
}

test('refuses an upload already attached to something else', async () => {
  const { useCase, saved } = harness({ asset: avatar(), attachable: false });
  await assert.rejects(useCase({ userId: ME, fields: { photoMediaId: PHOTO } }), { code: 'MEDIA_NOT_ATTACHABLE' });
  assert.equal(saved.length, 0);
});
