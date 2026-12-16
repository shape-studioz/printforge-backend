/** One spool's history. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeListSpoolUsage({ spoolRepository }) {
  return withDomainErrors(async function listSpoolUsage({ spoolId, userId, limit = 20, cursor = null }) {
    const spool = await spoolRepository.findById(spoolId, userId);
    if (!spool) throw new NotFoundError('Spool');

    const rows = await spoolRepository.listUsage({ spoolId, userId, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return { items: items.map(toolsMapper.toApiUsage), nextCursor };
  });
}
