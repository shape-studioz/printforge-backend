/**
 * One print, as it was actually run.
 *
 * The entity owns two things worth stating: a failure reason only makes sense on a
 * failure, and the cost of a print is the sum of its parts — computed once, here, so
 * the app's calculator and the server's totals cannot disagree.
 */
import { DomainValidationError } from '../errors.js';
import { PrintResult, FAILED_RESULTS } from '../constants/tools.js';
import { toCents, makeCurrency } from '../value-objects/money.js';

const MAX_TITLE = 200;
const MAX_NOTES = 8_000;

export function makePrintLog({
  id = null,
  userId,
  printerRowId = null,
  materialId = null,
  spoolId = null,
  postId = null,
  printRequestId = null,
  title,
  notes = '',
  result = PrintResult.SUCCESS,
  failureReason = null,
  durationMinutes = null,
  weightGrams = null,
  layerHeightMm = null,
  nozzleMm = null,
  materialCost = null,
  electricityCost = null,
  otherCost = null,
  materialCostCents = undefined,
  electricityCostCents = undefined,
  otherCostCents = undefined,
  currency = 'USD',
  printedAt = null,
  createdAt = null,
  updatedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!userId) issues.push({ field: 'userId', message: 'A log belongs to someone.' });

  const titleValue = String(title ?? '').trim();
  if (!titleValue || titleValue.length > MAX_TITLE) {
    issues.push({ field: 'title', message: 'Give the print a name.' });
  }

  const notesValue = String(notes ?? '').trim();
  if (notesValue.length > MAX_NOTES) issues.push({ field: 'notes', message: 'Those notes are too long.' });

  if (durationMinutes !== null && durationMinutes !== undefined) {
    const minutes = Number(durationMinutes);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 100_000) {
      issues.push({ field: 'durationMinutes', message: 'A duration is whole minutes.' });
    }
  }

  // A reason without a failure reads as a success that went wrong, and the history
  // becomes impossible to skim.
  const reason = failureReason ? String(failureReason).trim() : null;
  if (reason && !FAILED_RESULTS.includes(result)) {
    issues.push({ field: 'failureReason', message: 'Only a failed or partial print has a reason.' });
  }

  let material = materialCostCents;
  let electricity = electricityCostCents;
  let other = otherCostCents;
  let currencyValue = currency;
  try {
    if (material === undefined) material = toCents(materialCost, { field: 'materialCost' }) ?? 0;
    if (electricity === undefined) electricity = toCents(electricityCost, { field: 'electricityCost' }) ?? 0;
    if (other === undefined) other = toCents(otherCost, { field: 'otherCost' }) ?? 0;
    currencyValue = makeCurrency(currency);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }

  if (issues.length) throw new DomainValidationError(issues);

  const totalCents = (material ?? 0) + (electricity ?? 0) + (other ?? 0);

  return Object.freeze({
    id,
    userId,
    printerRowId,
    materialId,
    spoolId,
    postId,
    printRequestId,
    title: titleValue,
    notes: notesValue,
    result,
    failureReason: reason,
    durationMinutes: durationMinutes === null || durationMinutes === undefined ? null : Number(durationMinutes),
    weightGrams: weightGrams === null || weightGrams === undefined ? null : Number(weightGrams),
    layerHeightMm: layerHeightMm === null || layerHeightMm === undefined ? null : Number(layerHeightMm),
    nozzleMm: nozzleMm === null || nozzleMm === undefined ? null : Number(nozzleMm),
    materialCostCents: material ?? 0,
    electricityCostCents: electricity ?? 0,
    otherCostCents: other ?? 0,
    totalCostCents: totalCents,
    currency: currencyValue,
    printedAt,
    createdAt,
    updatedAt,
    deletedAt,

    isFailure: () => FAILED_RESULTS.includes(result),
    isDeleted: () => Boolean(deletedAt),
    isOwner: (uid) => Boolean(uid) && uid === userId,
  });
}

/**
 * What a print cost, from the settings and the facts.
 *
 * Kept in the domain and not in the client because the server quotes the same number
 * back on every log it stores — and because an estimate that two places compute
 * differently is worse than no estimate.
 */
export function estimateCost({
  grams = 0,
  durationMinutes = 0,
  spoolCostCents = null,
  spoolTotalGrams = null,
  defaults,
}) {
  const hours = (Number(durationMinutes) || 0) / 60;

  // Filament is priced from the spool it came off, not from a list price: that is what
  // this particular print actually cost its owner.
  const perGram =
    spoolCostCents != null && spoolTotalGrams
      ? Number(spoolCostCents) / Number(spoolTotalGrams)
      : 0;
  const materialCostCents = Math.round(perGram * (Number(grams) || 0));

  const kwh = ((Number(defaults.printerWatts) || 0) / 1000) * hours;
  const electricityCostCents = Math.round(kwh * (Number(defaults.electricityPerKwhCents) || 0));

  const machineCents = Math.round(hours * (Number(defaults.machineHourlyCents) || 0));
  const labourCents = Math.round(hours * (Number(defaults.labourHourlyCents) || 0));
  const otherCostCents = machineCents + labourCents;

  const subtotal = materialCostCents + electricityCostCents + otherCostCents;
  const margin = Math.round((subtotal * (Number(defaults.failureMarginPercent) || 0)) / 100);

  return {
    materialCostCents,
    electricityCostCents,
    otherCostCents,
    failureMarginCents: margin,
    totalCostCents: subtotal + margin,
    currency: defaults.currency ?? 'USD',
  };
}
