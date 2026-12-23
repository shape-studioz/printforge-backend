/**
 * A community's feed.
 *
 * This is the one place `visibility` bites: the room is readable by anyone, its posts
 * are not. `assertCanRead` answers 403 `COMMUNITY_PRIVATE` rather than an empty list,
 * so the client can show "join to see the posts" instead of "this room is empty".
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanRead } from '../../../domain/entities/community.entity.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { communityMapper, postMapper } from '../../mappers/index.js';

export function makeListCommunityPosts({ communityRepository, postRepository, publicUrl }) {
  return withDomainErrors(async function listCommunityPosts({
    communityId,
    user = null,
    sort = 'recent',
    limit = 20,
    cursor = null,
  }) {
    const viewerId = user?.id ?? null;
    const row = await communityRepository.findById(communityId, viewerId);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    assertCanRead({ community, membership: communityMapper.toMembership(row), user });

    const rows = await postRepository.list({
      communityId: community.id,
      viewerId,
      sort,
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (r) =>
      sort === 'top' ? { score: r.score, createdAt: r.created_at, id: r.id } : { createdAt: r.created_at, id: r.id },
    );
    return { items: items.map((r) => postMapper.toApiPostCard(r, { viewerId, publicUrl })), nextCursor };
  });
}
