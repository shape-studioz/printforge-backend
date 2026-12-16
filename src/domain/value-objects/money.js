/**
 * Money, in minor units.
 *
 * Stored and compared as an integer number of cents, never as a float: 19.99 does not
 * exist in binary floating point, and a marketplace that quietly rounds a few cents the
 * wrong way loses that argument with its users every time.
 *
 * The API speaks whole units (`12.50`) because that is what a person types; the
 * conversion happens here, in one place, and rounds half away from zero.
 */
import { DomainValidationError } from '../errors.js';

const MAX_MAJOR = 1_000_000;

export function toCents(amount, { field = 'amount' } = {}) {
  if (amount === null || amount === undefined || amount === '') return null;

  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0 || value > MAX_MAJOR) {
    throw new DomainValidationError([{ field, message: 'Enter an amount in whole currency units.' }]);
  }
  return Math.round(value * 100);
}

export function fromCents(cents) {
  if (cents === null || cents === undefined) return null;
  return Number(cents) / 100;
}

/** ISO 4217, three letters, uppercase. Not validated against a list — rates change. */
export function makeCurrency(code, { field = 'currency' } = {}) {
  const value = String(code ?? 'USD').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(value)) {
    throw new DomainValidationError([{ field, message: 'Use a three-letter currency code.' }]);
  }
  return value;
}

/** What the API hands back: the number, its currency, and nothing to misread. */
export function toApiMoney(cents, currency) {
  if (cents === null || cents === undefined) return null;
  return { amount: fromCents(cents), currency: currency ?? 'USD' };
}
