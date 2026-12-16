/**
 * One community, by id or by slug.
 *
 * A slug works everywhere an id does, because that is what gets shared: the link in a
 * chat message says `/c/ender-3-owners`, and requiring the client to resolve it first
 * would add a round trip to every opened link.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { communityMapper } from '../../mappers/index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function makeGetCommunity({ communityRepository }) {
  return withDomainErrors(async function getCommunity({ idOrSlug, viewerId = null }) {
    const row = UUID.test(idOrSlug)
      ? await communityRepository.findById(idOrSlug, viewerId)
      : await communityRepository.findBySlug(idOrSlug, viewerId);

    if (!row) throw new NotFoundError('Community');

    // The room itself is readable even when private — only its posts are gated — so
    // there is no `assertCanRead` here. The header is what makes joining possible.
    return communityMapper.toApiCommunity(row, { viewerId });
  });
}
