/**
 * Record a print that has been run.
 *
 * Two things happen here that the client should not have to orchestrate. The costs are
 * worked out server-side from the person's own settings unless they typed their own, so
 * every log is priced the same way. And if the print names a spool and a weight, the
 * filament comes off that spool in the same transaction — because a maker who logs a
 * 180 g print and then has to go and subtract 180 g by hand will stop doing one of the
 * two, and it will be the one that keeps the shelf honest.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { NotFoundError } from '../../errors/index.js';
import { makePrintLog, estimateCost } from '../../../domain/entities/print-log.entity.js';
import { assertUsable } from '../../../domain/entities/filament-spool.entity.js';
import { toolsMapper } from '../../mappers/index.js';
import { resolveDefaults } from './cost-defaults.js';

export function makeCreatePrintLog({
  printLogRepository,
  spoolRepository,
  costDefaultsRepository,
  transaction,
  logger = null,
}) {
  return withDomainErrors(async function createPrintLog({ userId, deductFromSpool = true, ...input }) {
    const defaults = await resolveDefaults(costDefaultsRepository, userId);

    let spoolRow = null;
    if (input.spoolId) {
      spoolRow = await spoolRepository.findById(input.spoolId, userId);
      if (!spoolRow) throw new NotFoundError('Spool');
    }

    const typedOwnCosts =
      input.materialCost !== undefined ||
      input.electricityCost !== undefined ||
      input.otherCost !== undefined;

    let costs = null;
    if (!typedOwnCosts) {
      costs = estimateCost({
        grams: input.weightGrams ?? 0,
        durationMinutes: input.durationMinutes ?? 0,
        spoolCostCents: spoolRow?.cost_cents ?? null,
        spoolTotalGrams: spoolRow ? Number(spoolRow.total_grams) : null,
        defaults,
      });
    }

    const log = makePrintLog({
      ...input,
      userId,
      currency: input.currency ?? defaults.currency,
      ...(costs
        ? {
            materialCostCents: costs.materialCostCents,
            electricityCostCents: costs.electricityCostCents,
            otherCostCents: costs.otherCostCents,
          }
        : {}),
    });

    // Only a finished print that used filament moves the shelf. A cancelled one at 2%
    // did use a little, but nobody knows how much, and a guess is worse than nothing.
    const grams = Number(log.weightGrams ?? 0);
    const shouldDeduct = Boolean(deductFromSpool && spoolRow && grams > 0);

    if (shouldDeduct) {
      assertUsable({
        spool: {
          remainingGrams: Number(spoolRow.remaining_grams),
          totalGrams: Number(spoolRow.total_grams),
        },
        grams,
      });
    }

    const { id } = await transaction.run(async () => {
      const created = await printLogRepository.create(log);

      if (shouldDeduct) {
        const moved = await spoolRepository.adjustRemaining({ spoolId: log.spoolId, userId, grams });
        if (moved) {
          await spoolRepository.recordUsage({
            spoolId: log.spoolId,
            userId,
            grams,
            printLogId: created.id,
            note: log.title,
          });
        } else {
          // The spool moved under us. The log is still a true record of the print, so it
          // stays; the shelf is simply left for the person to correct.
          logger?.warn({ spoolId: log.spoolId, grams }, 'spool not deducted: insufficient filament');
        }
      }

      return created;
    });

    return toolsMapper.toApiPrintLog(await printLogRepository.findById(id, userId));
  });
}
