/**
 * The feed, with its day buckets.
 *
 * The buckets are computed server-side so every client agrees on what "today" means —
 * on the client this is three time-zone bugs waiting to happen, one per platform.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { notificationMapper } from '../../mappers/index.js';

export function makeListNotifications({ notificationRepository, clock }) {
  return withDomainErrors(async function listNotifications({
    userId,
    unreadOnly = false,
    limit = 20,
    cursor = null,
  }) {
    const rows = await notificationRepository.list({ userId, unreadOnly, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    const now = clock.now();
    return {
      items: items.map((row) => notificationMapper.toApiNotification(row, { now })),
      nextCursor,
    };
  });
}
