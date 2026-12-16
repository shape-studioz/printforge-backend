/**
 * Close an account, or reopen it.
 *
 * A suspension carries a reason and, usually, an end date. Indefinite is allowed but is
 * the exception: it is the only state that needs a human to come back and lift it, and
 * a queue of those is how people stay banned for a week-long offence.
 *
 * Every session is revoked in the same transaction. A suspended account whose phone is
 * still signed in is not suspended.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { MODERATOR_ROLES, MAX_SUSPENSION_DAYS } from '../../../domain/constants/moderation.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { moderationMapper } from '../../mappers/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function makeSuspendUser({
  userRepository,
  sessionRepository,
  auditRepository,
  transaction,
  clock,
}) {
  return withDomainErrors(async function suspendUser(
    { moderator, targetUserId, reason, days = null },
    context = {},
  ) {
    if (targetUserId === moderator.id) {
      throw new ForbiddenError('You cannot suspend yourself.', 'SUSPEND_SELF');
    }

    const target = await userRepository.findById(targetUserId);
    if (!target) throw new NotFoundError('User');

    // A moderator suspending another moderator is almost always a mistake or a
    // compromised account; either way it is an admin's decision, not a peer's.
    if (MODERATOR_ROLES.includes(target.role) && moderator.role !== 'admin') {
      throw new ForbiddenError('Only an admin can suspend a moderator.', 'SUSPEND_STAFF');
    }

    const until =
      days === null || days === undefined
        ? null
        : new Date(clock.now().getTime() + Math.min(Number(days), MAX_SUSPENSION_DAYS) * DAY_MS);

    const row = await transaction.run(async () => {
      const suspended = await userRepository.suspend({
        userId: targetUserId,
        until,
        reason,
        moderatorId: moderator.id,
      });
      if (!suspended) throw new NotFoundError('User');
      await sessionRepository.revokeAllForUser(targetUserId, 'suspended');
      return suspended;
    });

    await auditRepository.record({
      action: AuditAction.ACCOUNT_SUSPENDED,
      actorId: moderator.id,
      entityType: 'user',
      entityId: targetUserId,
      data: { reason, until },
      context,
    });

    return moderationMapper.toApiSuspension(row);
  });
}

export function makeUnsuspendUser({ userRepository, auditRepository }) {
  return withDomainErrors(async function unsuspendUser({ moderator, targetUserId }, context = {}) {
    const row = await userRepository.unsuspend({ userId: targetUserId });
    if (!row) throw new NotFoundError('Suspended account');

    await auditRepository.record({
      action: AuditAction.ACCOUNT_UNSUSPENDED,
      actorId: moderator.id,
      entityType: 'user',
      entityId: targetUserId,
      context,
    });

    return moderationMapper.toApiSuspension(row);
  });
}
