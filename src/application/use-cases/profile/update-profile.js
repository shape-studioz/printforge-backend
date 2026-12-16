/**
 * Patch the profile.
 *
 * Only the keys the caller sent are touched, so a client that maps one field cannot
 * blank someone's bio — the usual way a profile editor eats data.
 */
import { ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { userMapper } from '../../mappers/index.js';

export function makeUpdateProfile({ userRepository, auditRepository }) {
  return withDomainErrors(async function updateProfile({ userId, fields }, context = {}) {
    if (fields.username && (await userRepository.isUsernameTaken(fields.username, userId))) {
      throw new ConflictError('That username is taken.', 'USERNAME_TAKEN');
    }

    const updated = await userRepository.updateProfile(userId, fields);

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
