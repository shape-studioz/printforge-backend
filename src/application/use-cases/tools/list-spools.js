/** The shelf. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeListSpools({ spoolRepository }) {
  return withDomainErrors(async function listSpools({
    userId,
    filter = 'all',
    materialId = null,
    limit = 20,
    cursor = null,
  }) {
    const rows = await spoolRepository.list({ userId, filter, materialId, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return { items: items.map(toolsMapper.toApiSpool), nextCursor };
  });
}
