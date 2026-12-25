/**
 * Block and unblock.
 *
 * Blocking also unfollows in both directions: leaving the follow in place would keep
 * the blocked person in a follower count and in the "people you know" suggestions, and
 * both are leaks of exactly the thing the block was meant to stop.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { NotFoundError } from '../../errors/index.js';
import { assertBlockable } from '../../../domain/entities/block.entity.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeBlockUser({
  blockRepository,
  userRepository,
  followRepository,
  auditRepository,
  transaction,
}) {
  /** Ends a follow or a waiting request in one direction, and moves the counters with it. */
  async function sever(followerId, followeeId) {
    await followRepository.deleteRequest({ requesterId: followerId, targetId: followeeId });
    if (!(await followRepository.unfollow({ followerId, followeeId }))) return;
    await userRepository.bumpStats(followerId, { following: -1 });
    await userRepository.bumpStats(followeeId, { followers: -1 });
  }

  return withDomainErrors(async function blockUser({ user, targetUserId, reason = null }, context = {}) {
    assertBlockable({ blockerId: user.id, blockedId: targetUserId });

    const target = await userRepository.findById(targetUserId);
    if (!target) throw new NotFoundError('User');

    await transaction.run(async () => {
      await blockRepository.block({ blockerId: user.id, blockedId: targetUserId, reason });
      await sever(user.id, targetUserId);
      await sever(targetUserId, user.id);
    });

    await auditRepository.record({
      action: AuditAction.USER_BLOCKED,
      actorId: user.id,
      entityType: 'user',
      entityId: targetUserId,
      data: { reason },
      context,
    });

    return { blocked: true, userId: targetUserId };
  });
}

export function makeUnblockUser({ blockRepository, auditRepository }) {
  return withDomainErrors(async function unblockUser({ user, targetUserId }, context = {}) {
    const removed = await blockRepository.unblock({ blockerId: user.id, blockedId: targetUserId });
    if (!removed) throw new NotFoundError('Block');

    await auditRepository.record({
      action: AuditAction.USER_UNBLOCKED,
      actorId: user.id,
      entityType: 'user',
      entityId: targetUserId,
      context,
    });

    return { blocked: false, userId: targetUserId };
  });
}

export function makeListBlocked({ blockRepository }) {
  return withDomainErrors(async function listBlocked({ userId, limit = 20, cursor = null }) {
    const rows = await blockRepository.listBlocked({ blockerId: userId, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.blocked_id,
    }));
    return { items: items.map(moderationMapper.toApiBlock), nextCursor };
  });
}
