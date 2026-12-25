/**
 * Follow or unfollow someone.
 *
 * Following a private account files a request instead, and the answer says so
 * (`requested: true`). Unfollowing also withdraws a request that is still waiting, so the
 * client has one switch for both.
 *
 * Both counters — the follower's `following` and the followee's `followers` — move in
 * the same transaction as the edge, and only when the edge actually changed. A double
 * tap on a flaky connection is a no-op, not a second follower.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { NotificationType } from '../../../domain/constants/notification.js';

export function makeFollowUser({
  followRepository,
  userRepository,
  blockRepository,
  auditRepository,
  transaction,
  notify,
}) {
  async function tell({ userId, actorId, type }) {
    const actor = await userRepository.findById(actorId);
    await notify({
      userId,
      actorId,
      actorName: actor?.display_name,
      type,
      entityType: 'user',
      entityId: actorId,
      data: { userId: actorId },
    });
  }

  return withDomainErrors(async function followUser({ followerId, followeeId, following }, context = {}) {
    if (followerId === followeeId) {
      throw new BadRequestError('You cannot follow yourself.', 'CANNOT_FOLLOW_SELF');
    }

    const target = await userRepository.findById(followeeId);
    if (!target || target.deleted_at || target.status !== 'active') throw new NotFoundError('User');

    // Answered as "no such person" so that a block never announces itself.
    if (following && (await blockRepository.isBlockedEitherWay({ userId: followerId, otherId: followeeId }))) {
      throw new NotFoundError('User');
    }

    const mustAsk =
      following && target.is_private && !(await followRepository.isFollowing({ followerId, followeeId }));

    if (mustAsk) {
      const isNew = await followRepository.createRequest({ requesterId: followerId, targetId: followeeId });
      if (isNew) await tell({ userId: followeeId, actorId: followerId, type: NotificationType.FOLLOW_REQUEST });
      const stats = await userRepository.getStats(followeeId);
      return { userId: followeeId, following: false, requested: true, followers: stats?.followers ?? 0 };
    }

    const changed = await transaction.run(async () => {
      await followRepository.deleteRequest({ requesterId: followerId, targetId: followeeId });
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
      await tell({ userId: followeeId, actorId: followerId, type: NotificationType.NEW_FOLLOWER });
    }

    const stats = await userRepository.getStats(followeeId);
    return { userId: followeeId, following, requested: false, followers: stats?.followers ?? 0 };
  });
}
