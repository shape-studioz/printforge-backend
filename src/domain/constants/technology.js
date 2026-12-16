/**
 * The two printing technologies this app distinguishes.
 *
 * MSLA and SLA are one technology here. The difference matters to engineers, not to
 * someone posting about a failed print, and every extra branch is a place for the
 * catalog and a profile to disagree.
 */

export const Technology = Object.freeze({
  FFF: 'FFF',
  RESIN: 'RESIN',
});

export const TECHNOLOGIES = Object.values(Technology);

/** The catalog CSVs say "Resin"; the app's enum says `Resin`. Both land here. */
export function normaliseTechnology(raw) {
  return String(raw).trim().toUpperCase() === 'RESIN' ? Technology.RESIN : Technology.FFF;
}
