/**
 * Patch the profile.
 *
 * Only the keys the caller sent are touched, so a client that maps one field cannot
 * blank someone's bio — the usual way a profile editor eats data.
 *
 * ### The photo
 *
 * The client sends `photoMediaId`, the id of an upload it has already committed. Storing
 * that id alone is not enough: every reader of a profile — `/me`, a post's byline, a
 * follower list — reads `photo_url`, and nothing else ever turned the id into one. A photo
 * could be uploaded, committed and saved with a 200 at every step and still never appear
 * anywhere. So the URL is resolved here, at the one place the id is set.
 *
 * The upload must be this person's own, committed, and an avatar. The attach step's
 * `entity_id IS NULL` guard is what stops someone pointing their profile at a photo that
 * belongs to another person's post.
 *
 * ### Going public
 *
 * Anyone still waiting for approval is let in: there is nothing left to approve, and a
 * request nobody can answer would sit there forever.
 */
import { BadRequestError, ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { userMapper } from '../../mappers/index.js';
import { MediaKind, MediaStatus } from '../../../domain/constants/media.js';

export function makeUpdateProfile({
  userRepository,
  followRepository,
  auditRepository,
  mediaRepository,
  storage,
  transaction,
}) {
  /**
   * The fields with the photo resolved: `photoUrl` set alongside `photoMediaId`, or both
   * cleared when the client sends `null` to remove the picture.
   */
  async function resolvePhoto(userId, fields) {
    if (!('photoMediaId' in fields)) return fields;

    const id = fields.photoMediaId;
    if (id == null) return { ...fields, photoMediaId: null, photoUrl: null };

    const asset = await mediaRepository.findById(id);
    const usable =
      asset &&
      asset.owner_id === userId &&
      asset.status === MediaStatus.COMMITTED &&
      asset.kind === MediaKind.AVATAR;
    if (!usable) {
      throw new BadRequestError(
        'That photo is not ready, not yours, or not a profile photo.',
        'MEDIA_NOT_ATTACHABLE',
        { mediaIds: [id] },
      );
    }

    const [attached] = await mediaRepository.attachToEntity({
      ids: [id],
      ownerId: userId,
      entityType: 'user',
      entityId: userId,
    });
    if (!attached) {
      throw new BadRequestError('That photo is already used elsewhere.', 'MEDIA_NOT_ATTACHABLE', { mediaIds: [id] });
    }

    return { ...fields, photoMediaId: id, photoUrl: storage.publicUrl(attached.object_path) };
  }

  async function admitEveryoneWaiting(userId) {
    const admitted = await followRepository.acceptAllRequests(userId);
    if (!admitted.length) return;
    await userRepository.bumpStats(userId, { followers: admitted.length });
    for (const followerId of admitted) await userRepository.bumpStats(followerId, { following: 1 });
  }

  return withDomainErrors(async function updateProfile({ userId, fields }, context = {}) {
    if (fields.username && (await userRepository.isUsernameTaken(fields.username, userId))) {
      throw new ConflictError('That username is taken.', 'USERNAME_TAKEN');
    }

    const resolved = await resolvePhoto(userId, fields);
    const updated =
      fields.isPrivate === false
        ? await transaction.run(async () => {
            await admitEveryoneWaiting(userId);
            return userRepository.updateProfile(userId, resolved);
          })
        : await userRepository.updateProfile(userId, resolved);

    await auditRepository.record({
      action: AuditAction.PROFILE_UPDATED,
      actorId: userId,
      entityType: 'user',
      entityId: userId,
      data: { fields: Object.keys(fields) },
      context,
    });

    return userMapper.toApiOwnProfile(updated);
  });
}
