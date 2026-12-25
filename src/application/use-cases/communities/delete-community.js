/**
 * Close a community. Owner, or a platform admin.
 *
 * Soft delete, and the posts written in it are *not* deleted with it: the foreign key
 * is `ON DELETE SET NULL`, so they return to the global feed. Someone's question and
 * the answer that solved it should not disappear because a room they posted it in was
 * closed two years later.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { communityMapper } from '../../mappers/index.js';

export function makeDeleteCommunity({
  communityRepository,
  conversationRepository,
  auditRepository,
  transaction,
}) {
  return withDomainErrors(async function deleteCommunity({ communityId, user }, context = {}) {
    const row = await communityRepository.findById(communityId, user.id);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    const membership = communityMapper.toMembership(row);
    if (!community.isOwner(membership, user)) {
      throw new ForbiddenError('Only the owner can close a community.', 'NOT_COMMUNITY_OWNER');
    }

    const deleted = await transaction.run(async () => {
      await conversationRepository.closeCommunityRoom(communityId);
      return communityRepository.softDelete(communityId);
    });
    if (!deleted) throw new NotFoundError('Community');

    await auditRepository.record({
      action: AuditAction.COMMUNITY_DELETED,
      actorId: user.id,
      entityType: 'community',
      entityId: communityId,
      data: { slug: community.slug, members: community.memberCount },
      context,
    });
  });
}
