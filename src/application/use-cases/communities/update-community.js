/**
 * Edit a community's settings. Staff only.
 *
 * The slug is not editable and is not in the patch at all. Links into a community get
 * shared and deep-linked; renaming the address breaks every one of them, silently, for
 * everyone except the person who did it.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanModerate } from '../../../domain/entities/community.entity.js';
import { communityMapper } from '../../mappers/index.js';

export function makeUpdateCommunity({ communityRepository }) {
  return withDomainErrors(async function updateCommunity({ communityId, user, fields }) {
    const row = await communityRepository.findById(communityId, user.id);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    const membership = communityMapper.toMembership(row);
    assertCanModerate({ community, membership, user });

    // Run the patch through the entity so its rules — name length, rule count, tag
    // normalisation — apply to an edit exactly as they did to the creation.
    const next = communityMapper.toDomainCommunity({ ...row, ...toRow(fields) });

    await communityRepository.update(communityId, {
      ...fields,
      ...(fields.tags ? { tags: [...next.tags] } : {}),
      ...(fields.rules ? { rules: [...next.rules] } : {}),
    });

    return communityMapper.toApiCommunity(await communityRepository.findById(communityId, user.id), {
      viewerId: user.id,
    });
  });
}

/** The patch is in API words; the entity reads row words. */
function toRow(fields) {
  const row = {};
  if ('name' in fields) row.name = fields.name;
  if ('description' in fields) row.description = fields.description;
  if ('visibility' in fields) row.visibility = fields.visibility;
  if ('joinPolicy' in fields) row.join_policy = fields.joinPolicy;
  if ('tech' in fields) row.tech = fields.tech;
  if ('printerId' in fields) row.printer_id = fields.printerId;
  if ('tags' in fields) row.tags = fields.tags;
  if ('rules' in fields) row.rules = fields.rules;
  if ('avatarUrl' in fields) row.avatar_url = fields.avatarUrl;
  if ('bannerUrl' in fields) row.banner_url = fields.bannerUrl;
  return row;
}
