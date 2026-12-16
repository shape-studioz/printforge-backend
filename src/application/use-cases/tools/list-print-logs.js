/** The history, newest first. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeListPrintLogs({ printLogRepository }) {
  return withDomainErrors(async function listPrintLogs({
    userId,
    result = null,
    printerRowId = null,
    spoolId = null,
    limit = 20,
    cursor = null,
  }) {
    const rows = await printLogRepository.list({ userId, result, printerRowId, spoolId, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      printedAt: row.printed_at,
      id: row.id,
    }));
    return { items: items.map(toolsMapper.toApiPrintLog), nextCursor };
  });
}
