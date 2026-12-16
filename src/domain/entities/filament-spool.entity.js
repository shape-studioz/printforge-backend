/**
 * A spool, and what is left of it.
 *
 * `remaining` can never exceed `total` and can never go below zero — both enforced here
 * and by a table constraint, because the number is written from two directions (a usage
 * row, and a manual correction) and the one that is wrong is the one nobody checked.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { toCents, makeCurrency } from '../value-objects/money.js';

export function makeFilamentSpool({
  id = null,
  userId,
  materialId = null,
  brand = null,
  colorName = null,
  colorHex = null,
  diameterMm = 1.75,
  totalGrams,
  remainingGrams = undefined,
  cost = null,
  costCents = undefined,
  currency = 'USD',
  purchasedAt = null,
  openedAt = null,
  finishedAt = null,
  notes = '',
  createdAt = null,
  updatedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!userId) issues.push({ field: 'userId', message: 'A spool belongs to someone.' });

  const total = Number(totalGrams);
  if (!Number.isFinite(total) || total <= 0 || total > 100_000) {
    issues.push({ field: 'totalGrams', message: 'A spool weighs between 1 and 100,000 grams.' });
  }

  const remaining = remainingGrams === undefined ? total : Number(remainingGrams);
  if (!Number.isFinite(remaining) || remaining < 0) {
    issues.push({ field: 'remainingGrams', message: 'What is left cannot be negative.' });
  } else if (Number.isFinite(total) && remaining > total) {
    issues.push({ field: 'remainingGrams', message: 'A spool cannot hold more than it started with.' });
  }

  if (colorHex && !/^#[0-9A-Fa-f]{6}$/.test(colorHex)) {
    issues.push({ field: 'colorHex', message: 'Use a hex colour like #1A2B3C.' });
  }

  let cents = costCents;
  let currencyValue = currency;
  try {
    if (cents === undefined) cents = toCents(cost, { field: 'cost' });
    currencyValue = makeCurrency(currency);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }

  if (issues.length) throw new DomainValidationError(issues);

  return Object.freeze({
    id,
    userId,
    materialId,
    brand: brand ? String(brand).trim() : null,
    colorName: colorName ? String(colorName).trim() : null,
    colorHex: colorHex ? colorHex.toUpperCase() : null,
    diameterMm: Number(diameterMm) || 1.75,
    totalGrams: total,
    remainingGrams: remaining,
    costCents: cents ?? null,
    currency: currencyValue,
    purchasedAt,
    openedAt,
    finishedAt,
    notes: String(notes ?? '').trim(),
    createdAt,
    updatedAt,
    deletedAt,

    isFinished: () => remaining <= 0 || Boolean(finishedAt),
    percentRemaining: () => (total > 0 ? Math.round((remaining / total) * 100) : 0),
    costPerGramCents: () => (cents != null && total > 0 ? cents / total : null),
    isOwner: (uid) => Boolean(uid) && uid === userId,
  });
}

/**
 * Can this much come off the spool?
 *
 * Refused rather than clamped: silently taking 200 g off a spool with 50 g left would
 * make the shelf agree with nothing in the real world, and the person would find out
 * halfway through a print.
 */
export function assertUsable({ spool, grams }) {
  if (!spool) throw new DomainError('That spool does not exist.', 'SPOOL_NOT_FOUND');
  const amount = Number(grams);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new DomainError('Say how many grams.', 'USAGE_AMOUNT_INVALID');
  }
  if (amount > 0 && amount > spool.remainingGrams) {
    throw new DomainError(
      `That spool only has ${spool.remainingGrams} g left.`,
      'SPOOL_INSUFFICIENT',
    );
  }
  // A negative amount is a correction putting filament back; it cannot overfill.
  if (amount < 0 && spool.remainingGrams - amount > spool.totalGrams) {
    throw new DomainError('A spool cannot hold more than it started with.', 'SPOOL_OVERFILL');
  }
}
