/**
 * "What will this print cost?" — answered before it is run.
 *
 * The same function the log writer uses, exposed on its own, so the calculator screen
 * and the saved log can never disagree about the arithmetic.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { estimateCost } from '../../../domain/entities/print-log.entity.js';
import { toolsMapper } from '../../mappers/index.js';
import { resolveDefaults } from './cost-defaults.js';

export function makeEstimatePrintCost({ costDefaultsRepository, spoolRepository }) {
  return withDomainErrors(async function estimatePrintCost({
    userId,
    grams = 0,
    durationMinutes = 0,
    spoolId = null,
    pricePerKg = null,
    currency = null,
  }) {
    const defaults = await resolveDefaults(costDefaultsRepository, userId);

    let spoolCostCents = null;
    let spoolTotalGrams = null;

    if (spoolId) {
      const spool = await spoolRepository.findById(spoolId, userId);
      if (!spool) throw new NotFoundError('Spool');
      spoolCostCents = spool.cost_cents;
      spoolTotalGrams = Number(spool.total_grams);
    } else if (pricePerKg !== null && pricePerKg !== undefined) {
      // No spool chosen: price the filament from a figure typed on the screen instead.
      spoolCostCents = Math.round(Number(pricePerKg) * 100);
      spoolTotalGrams = 1000;
    }

    const estimate = estimateCost({
      grams,
      durationMinutes,
      spoolCostCents,
      spoolTotalGrams,
      defaults: { ...defaults, currency: currency ?? defaults.currency },
    });

    return toolsMapper.toApiEstimate(estimate);
  });
}
