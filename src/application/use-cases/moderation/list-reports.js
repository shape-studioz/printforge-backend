/** The moderator's queue: urgent first, then oldest first. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeListReports({ reportRepository }) {
  return withDomainErrors(async function listReports({
    status = null,
    targetType = null,
    reason = null,
    limit = 20,
    cursor = null,
  }) {
    const rows = await reportRepository.listForModerator({ status, targetType, reason, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      urgent: Boolean(row.urgent),
      createdAt: row.created_at,
      id: row.id,
    }));
    return { items: items.map(moderationMapper.toModeratorReport), nextCursor };
  });
}
