/** What I have reported, and whether it was dealt with. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeListMyReports({ reportRepository }) {
  return withDomainErrors(async function listMyReports({ userId, limit = 20, cursor = null }) {
    const rows = await reportRepository.listByReporter({ reporterId: userId, limit, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return { items: items.map(moderationMapper.toApiReport), nextCursor };
  });
}
