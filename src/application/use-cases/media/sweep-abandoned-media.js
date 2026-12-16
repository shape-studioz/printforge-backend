/**
 * Collect uploads nobody finished.
 *
 * Two kinds: a signed URL that was never used, and a committed asset that was never
 * attached to anything — an abandoned composer. Both cost money for as long as they sit
 * there, and neither is reachable by anyone.
 *
 * Database first, bucket second, for the same reason as a single delete.
 */
export function makeSweepAbandonedMedia({ mediaRepository, storage, logger }) {
  return async function sweepAbandonedMedia({ olderThanHours = 24, limit = 500 } = {}) {
    const rows = await mediaRepository.findSweepable({ olderThanHours, limit });
    let removed = 0;

    for (const row of rows) {
      await mediaRepository.markDeleted(row.id);
      const deleted = await storage.deleteObject(row.object_path).catch(() => false);
      if (deleted) removed += 1;
    }

    if (rows.length) logger.info({ candidates: rows.length, removed }, 'swept abandoned uploads');
    return { candidates: rows.length, removed };
  };
}
