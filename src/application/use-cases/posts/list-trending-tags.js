/** What people are posting about lately. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { postMapper } from '../../mappers/index.js';

export function makeListTrendingTags({ postRepository }) {
  return withDomainErrors(async function listTrendingTags({ days = 14, limit = 20 } = {}) {
    const rows = await postRepository.listTrendingTags({ days, limit });
    return rows.map(postMapper.toApiTrendingTag);
  });
}
