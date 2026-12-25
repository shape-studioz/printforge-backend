/**
 * The people waiting to follow a private account, and the answer they get.
 *
 * A declined request is simply removed. Nobody is told they were turned down, and they may
 * ask again; blocking is the way to stop that.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { userMapper } from '../../mappers/index.js';

export function makeListFollowRequests({ followRepository }) {
  return withDomainErrors(async function listFollowRequests({ userId, limit = 20, cursor = null }) {
    const rows = await followRepository.listRequests({ targetId: userId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => userMapper.toApiUserCard(row, { viewerId: userId })), nextCursor };
  });
}

export function makeAnswerFollowRequest({
  followRepository,
  userRepository,
  auditRepository,
  transaction,
  notify,
}) {
  return withDomainErrors(async function answerFollowRequest({ userId, requesterId, accept }, context = {}) {
    await transaction.run(async () => {
      // Deleting first is the guard: only a request that was really there becomes a follow.
      const waiting = await followRepository.deleteRequest({ requesterId, targetId: userId });
      if (!waiting) throw new NotFoundError('Follow request');
      if (!accept) return;

      const moved = await followRepository.follow({ followerId: requesterId, followeeId: userId });
      if (moved) {
        await userRepository.bumpStats(requesterId, { following: 1 });
        await userRepository.bumpStats(userId, { followers: 1 });
      }
    });

    if (accept) {
      await auditRepository.record({
        action: AuditAction.USER_FOLLOWED,
        actorId: requesterId,
        entityType: 'user',
        entityId: userId,
        context,
      });
      const actor = await userRepository.findById(userId);
      await notify({
        userId: requesterId,
        actorId: userId,
        actorName: actor?.display_name,
        type: NotificationType.FOLLOW_ACCEPTED,
        entityType: 'user',
        entityId: userId,
        data: { userId },
      });
    }

    return { userId: requesterId, accepted: accept };
  });
}
