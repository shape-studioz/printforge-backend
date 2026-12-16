/**
 * Follow or unfollow someone.
 *
 * Both counters — the follower's `following` and the followee's `followers` — move in
 * the same transaction as the edge, and only when the edge actually changed. A double
 * tap on a flaky connection is a no-op, not a second follower.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { NotificationType } from '../../../domain/constants/notification.js';

export function makeFollowUser({ followRepository, userRepository, auditRepository, transaction, notify }) {
  return withDomainErrors(async function followUser({ followerId, followeeId, following }, context = {}) {
    if (followerId === followeeId) {
      throw new BadRequestError('You cannot follow yourself.', 'CANNOT_FOLLOW_SELF');
    }

    const target = await userRepository.findById(followeeId);
    if (!target || target.deleted_at || target.status !== 'active') throw new NotFoundError('User');

    const changed = await transaction.run(async () => {
      const moved = following
        ? await followRepository.follow({ followerId, followeeId })
        : await followRepository.unfollow({ followerId, followeeId });

      if (moved) {
        const delta = following ? 1 : -1;
        await userRepository.bumpStats(followerId, { following: delta });
        await userRepository.bumpStats(followeeId, { followers: delta });
      }
      return moved;
    });

    if (changed) {
      await auditRepository.record({
        action: following ? AuditAction.USER_FOLLOWED : AuditAction.USER_UNFOLLOWED,
        actorId: followerId,
        entityType: 'user',
        entityId: followeeId,
        context,
      });
    }

    if (changed && following) {
      const actor = await userRepository.findById(followerId);
      await notify({
        userId: followeeId,
        actorId: followerId,
        actorName: actor?.display_name,
        type: NotificationType.NEW_FOLLOWER,
        entityType: 'user',
        entityId: followerId,
        data: { userId: followerId },
      });
    }

    const stats = await userRepository.getStats(followeeId);
    return { userId: followeeId, following, followers: stats?.followers ?? 0 };
  });
}
