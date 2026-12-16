/**
 * The calculator's settings.
 *
 * Reading never 404s: someone who has not opened the screen gets the service-wide
 * fallbacks, so every caller can assume a complete set of numbers.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { DEFAULT_COSTS } from '../../../domain/constants/tools.js';
import { toCents } from '../../../domain/value-objects/money.js';
import { toolsMapper } from '../../mappers/index.js';

/** The row a user has, or the fallbacks — always a full set, in cents. */
export async function resolveDefaults(costDefaultsRepository, userId) {
  const row = await costDefaultsRepository.get(userId);
  if (!row) return { ...DEFAULT_COSTS, isDefault: true };
  return {
    electricityPerKwhCents: Number(row.electricity_per_kwh_cents),
    printerWatts: Number(row.printer_watts),
    machineHourlyCents: Number(row.machine_hourly_cents),
    labourHourlyCents: Number(row.labour_hourly_cents),
    failureMarginPercent: Number(row.failure_margin_percent),
    currency: row.currency,
    isDefault: false,
  };
}

export function makeGetCostDefaults({ costDefaultsRepository }) {
  return withDomainErrors(async function getCostDefaults({ userId }) {
    const row = await costDefaultsRepository.get(userId);
    if (!row) {
      return { ...toolsMapper.toApiCostDefaults(toolsMapper.defaultsRow(DEFAULT_COSTS)), isDefault: true };
    }
    return { ...toolsMapper.toApiCostDefaults(row), isDefault: false };
  });
}

export function makeUpdateCostDefaults({ costDefaultsRepository }) {
  return withDomainErrors(async function updateCostDefaults({ userId, ...patch }) {
    const existing = await resolveDefaults(costDefaultsRepository, userId);

    // The API speaks whole currency units; the table stores minor ones. The conversion
    // happens here and nowhere else, as it does for every other price in the product.
    const asCents = (value, field) =>
      value === undefined ? undefined : toCents(value, { field });

    // The first save writes a whole row: the columns the person did not touch take the
    // fallback they have been seeing, not a zero they never chose.
    const fields = {
      electricityPerKwhCents:
        asCents(patch.electricityPerKwh, 'electricityPerKwh') ?? existing.electricityPerKwhCents,
      printerWatts: patch.printerWatts ?? existing.printerWatts,
      machineHourlyCents: asCents(patch.machineHourly, 'machineHourly') ?? existing.machineHourlyCents,
      labourHourlyCents: asCents(patch.labourHourly, 'labourHourly') ?? existing.labourHourlyCents,
      failureMarginPercent: patch.failureMarginPercent ?? existing.failureMarginPercent,
      currency: patch.currency ?? existing.currency,
    };

    const row = await costDefaultsRepository.upsert({ userId, fields });
    return { ...toolsMapper.toApiCostDefaults(row), isDefault: false };
  });
}
