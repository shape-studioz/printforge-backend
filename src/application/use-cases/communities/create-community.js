/**
 * Start a community.
 *
 * The creator becomes its owner in the same transaction as the row. A community with
 * no owner cannot be moderated, cannot approve anyone and cannot be handed on — and the
 * window between "created" and "owner added" is exactly where a crash would leave one.
 */
import { ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeCommunity } from '../../../domain/entities/community.entity.js';
import { MemberRole, MembershipStatus } from '../../../domain/constants/community.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { communityMapper } from '../../mappers/index.js';

export function makeCreateCommunity({ communityRepository, auditRepository, transaction }) {
  return withDomainErrors(async function createCommunity(input, context = {}) {
    const community = makeCommunity(input);

    if (await communityRepository.isSlugTaken(community.slug)) {
      throw new ConflictError('That address is taken. Pick another name.', 'COMMUNITY_SLUG_TAKEN');
    }

    const created = await transaction.run(async () => {
      const row = await communityRepository.create(community);

      await communityRepository.addMember({
        communityId: row.id,
        userId: community.createdBy,
        role: MemberRole.OWNER,
        status: MembershipStatus.ACTIVE,
      });
      await communityRepository.adjustCounters(row.id, { members: 1 });

      return row;
    });

    await auditRepository.record({
      action: AuditAction.COMMUNITY_CREATED,
      actorId: community.createdBy,
      entityType: 'community',
      entityId: created.id,
      data: { slug: created.slug },
      context,
    });

    return communityMapper.toApiCommunity(
      await communityRepository.findById(created.id, community.createdBy),
      { viewerId: community.createdBy },
    );
  });
}
