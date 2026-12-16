/**
 * Take filament off a spool — or put it back.
 *
 * The ledger row and the spool's remaining grams move in one transaction. Separately
 * they are two numbers that disagree after the first crash, and the one people trust is
 * the one on the shelf, which is the one that would be wrong.
 *
 * A negative amount is a correction, not an error: someone weighed the spool and found
 * the running total had drifted. Recording it as a row keeps the drift visible.
 */
import { NotFoundError, ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertUsable } from '../../../domain/entities/filament-spool.entity.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeRecordSpoolUsage({ spoolRepository, transaction }) {
  return withDomainErrors(async function recordSpoolUsage({
    spoolId,
    userId,
    grams,
    printLogId = null,
    note = '',
  }) {
    const row = await spoolRepository.findById(spoolId, userId);
    if (!row) throw new NotFoundError('Spool');

    assertUsable({
      spool: { remainingGrams: Number(row.remaining_grams), totalGrams: Number(row.total_grams) },
      grams,
    });

    const result = await transaction.run(async () => {
      const moved = await spoolRepository.adjustRemaining({ spoolId, userId, grams });
      // The statement carries the same bounds the domain just checked. If it matches no
      // row, something changed under us between the read and the write.
      if (!moved) {
        throw new ConflictError('That spool changed while you were writing.', 'SPOOL_CONFLICT');
      }
      const usage = await spoolRepository.recordUsage({ spoolId, userId, grams, printLogId, note });
      return { moved, usage };
    });

    return {
      usage: toolsMapper.toApiUsage({ ...result.usage, print_log_title: null }),
      spool: toolsMapper.toApiSpool(await spoolRepository.findById(spoolId, userId)),
    };
  });
}
