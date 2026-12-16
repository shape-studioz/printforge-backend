/**
 * The settings a print was made with: layer height, temperatures, speed, infill.
 *
 * This is the single most useful thing on a question and the most commonly left out.
 * Every field is optional — demanding all of them would stop a beginner asking at all,
 * which is the opposite of the point — but anything that *is* given has to be plausible.
 *
 * The ranges are physical, not fussy: a 0.6 mm layer height on a 0.4 nozzle is unusual
 * but real, so it passes; a 3000 °C nozzle is a typo or a broken client, so it does not.
 * Letting that through means somebody answers a question about a number that never
 * existed.
 */
import { DomainValidationError } from '../errors.js';

const FIELDS = {
  layerHeightMm: { min: 0.01, max: 2, label: 'Layer height' },
  nozzleTempC: { min: 150, max: 500, label: 'Nozzle temperature' },
  bedTempC: { min: 0, max: 200, label: 'Bed temperature' },
  chamberTempC: { min: 0, max: 120, label: 'Chamber temperature' },
  printSpeedMmS: { min: 1, max: 1000, label: 'Print speed' },
  infillPercent: { min: 0, max: 100, label: 'Infill' },
  nozzleMm: { min: 0.1, max: 2, label: 'Nozzle size' },
  wallCount: { min: 0, max: 20, label: 'Wall count', integer: true },
  // Resin
  exposureSeconds: { min: 0.1, max: 120, label: 'Exposure time' },
  liftSpeedMmMin: { min: 1, max: 500, label: 'Lift speed' },
};

export function makePrintContext(raw = {}) {
  if (raw === null || raw === undefined) return Object.freeze({});
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DomainValidationError([{ field: 'printContext', message: 'Print settings must be an object.' }]);
  }

  const issues = [];
  const context = {};

  for (const [key, rule] of Object.entries(FIELDS)) {
    const value = raw[key];
    if (value === undefined || value === null || value === '') continue;

    const number = Number(value);
    if (!Number.isFinite(number)) {
      issues.push({ field: `printContext.${key}`, message: `${rule.label} must be a number.` });
      continue;
    }
    if (rule.integer && !Number.isInteger(number)) {
      issues.push({ field: `printContext.${key}`, message: `${rule.label} must be a whole number.` });
      continue;
    }
    if (number < rule.min || number > rule.max) {
      issues.push({
        field: `printContext.${key}`,
        message: `${rule.label} should be between ${rule.min} and ${rule.max}.`,
      });
      continue;
    }
    context[key] = number;
  }

  if (typeof raw.supports === 'boolean') context.supports = raw.supports;
  if (typeof raw.filamentBrand === 'string' && raw.filamentBrand.trim()) {
    context.filamentBrand = raw.filamentBrand.trim().slice(0, 60);
  }
  if (typeof raw.slicer === 'string' && raw.slicer.trim()) {
    context.slicer = raw.slicer.trim().slice(0, 60);
  }

  if (issues.length) throw new DomainValidationError(issues);
  return Object.freeze(context);
}

export const PRINT_CONTEXT_FIELDS = Object.freeze(Object.keys(FIELDS));
