/**
 * The maker's own tools: a print log, a filament shelf, and the numbers behind the
 * cost calculator.
 */

export const PrintResult = Object.freeze({
  SUCCESS: 'success',
  PARTIAL: 'partial',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
});

export const PRINT_RESULTS = Object.values(PrintResult);

/** Results that may carry a reason — and that the failure-rate figure counts. */
export const FAILED_RESULTS = Object.freeze([PrintResult.PARTIAL, PrintResult.FAILED]);

export const SpoolFilter = Object.freeze({
  ALL: 'all',
  OPEN: 'open',
  FINISHED: 'finished',
});

export const SPOOL_FILTERS = Object.values(SpoolFilter);

/**
 * The service-wide fallbacks, in minor units.
 *
 * A person who has never opened the settings still gets a number that is roughly right
 * rather than a zero that silently claims printing is free.
 */
export const DEFAULT_COSTS = Object.freeze({
  electricityPerKwhCents: 15,
  printerWatts: 120,
  machineHourlyCents: 0,
  labourHourlyCents: 0,
  failureMarginPercent: 0,
  currency: 'USD',
});

export const DEFAULT_SPOOL_GRAMS = 1_000;
