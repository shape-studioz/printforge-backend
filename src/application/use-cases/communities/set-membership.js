/**
 * The moderation lever: approve, reject, promote, demote, ban, unban, remove.
 *
 * One use case rather than seven, because all seven are "write a role and a status, and
 * move the member count if the person crossed in or out of active". Seven copies of
 * that arithmetic would be six chances to leave the count wrong.
 *
 * Only an owner may make another owner, and only an owner may act on one — otherwise a
 * moderator could demote the person who appointed them.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanModerate } from '../../../domain/entities/community.entity.js';
import { MemberRole, MembershipStatus } from '../../../domain/constants/community.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { communityMapper } from '../../mappers/index.js';

export function makeSetMembership({
  communityRepository,
  conversationRepository,
  auditRepository,
  transaction,
  notify,
}) {
  return withDomainErrors(async function setMembership(
    { communityId, actor, userId, role = null, status = null, remove = false },
    context = {},
  ) {
    const row = await communityRepository.findById(communityId, actor.id);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    const actorMembership = communityMapper.toMembership(row);
    assertCanModerate({ community, membership: actorMembership, user: actor });

    const target = await communityRepository.getMembership({ communityId, userId });
    if (!target) throw new NotFoundError('Member');

    const actorIsOwner = community.isOwner(actorMembership, actor);
    if ((target.role === MemberRole.OWNER || role === MemberRole.OWNER) && !actorIsOwner) {
      throw new ForbiddenError('Only an owner can do that.', 'NOT_COMMUNITY_OWNER');
    }
    if (userId === actor.id && (remove || status === MembershipStatus.BANNED)) {
      throw new BadRequestError('Use leave instead.', 'CANNOT_MODERATE_SELF');
    }
    if (target.role === MemberRole.OWNER && (remove || status === MembershipStatus.BANNED)) {
      const owners = await communityRepository.countOwners(communityId);
      if (owners <= 1) {
        throw new BadRequestError('A community keeps at least one owner.', 'LAST_OWNER_CANNOT_LEAVE');
      }
    }

    const wasActive = target.status === MembershipStatus.ACTIVE;
    const willBeActive = remove ? false : (status ?? target.status) === MembershipStatus.ACTIVE;

    const result = await transaction.run(async () => {
      const updated = remove
        ? null
        : await communityRepository.setMembership({ communityId, userId, role, status });

      if (remove) await communityRepository.removeMember({ communityId, userId });

      if (!willBeActive) await conversationRepository.leaveCommunityRoom({ communityId, userId });

      if (wasActive !== willBeActive) {
        await communityRepository.adjustCounters(communityId, { members: willBeActive ? 1 : -1 });
      }
      return updated;
    });

    await auditRepository.record({
      action: AuditAction.COMMUNITY_MEMBERSHIP_CHANGED,
      actorId: actor.id,
      entityType: 'community',
      entityId: communityId,
      data: { userId, role, status, removed: remove },
      context,
    });

    if (!wasActive && willBeActive) {
      await notify({
        userId,
        actorId: actor.id,
        actorName: null,
        type: NotificationType.COMMUNITY_JOIN_APPROVED,
        entityType: 'community',
        entityId: communityId,
        subject: community.name,
        data: { communityId },
      });
    }

    return {
      communityId,
      userId,
      role: result?.role ?? null,
      status: remove ? null : (result?.status ?? target.status),
    };
  });
}
