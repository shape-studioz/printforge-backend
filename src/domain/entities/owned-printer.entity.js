/**
 * A machine someone says they own.
 *
 * One entity per *configuration*, not per model: five identical A1s are one row with
 * `quantity = 5`, but an A1 with a 0.4 nozzle and an A1 with a 0.6 are two, because that
 * distinction is what makes an answer useful to the person asking.
 */
import { DomainValidationError } from '../errors.js';
import { TECHNOLOGIES } from '../constants/technology.js';

const MIN_QUANTITY = 1;
const MAX_QUANTITY = 999;
const MIN_NOZZLE_MM = 0.1;
const MAX_NOZZLE_MM = 2.0;

export function makeOwnedPrinter({
  id = null,
  printerId,
  displayName = null,
  brand = null,
  model = null,
  tech = null,
  nozzleMm = null,
  quantity = 1,
  position = 0,
} = {}) {
  const issues = [];

  if (!printerId || typeof printerId !== 'string') {
    issues.push({ field: 'printerId', message: 'Pick a printer from the catalog.' });
  }

  const quantityValue = Number(quantity);
  if (!Number.isInteger(quantityValue) || quantityValue < MIN_QUANTITY || quantityValue > MAX_QUANTITY) {
    issues.push({ field: 'quantity', message: `Quantity is between ${MIN_QUANTITY} and ${MAX_QUANTITY}.` });
  }

  let nozzleValue = null;
  if (nozzleMm !== null && nozzleMm !== undefined && nozzleMm !== '') {
    nozzleValue = Number(nozzleMm);
    if (!Number.isFinite(nozzleValue) || nozzleValue < MIN_NOZZLE_MM || nozzleValue > MAX_NOZZLE_MM) {
      issues.push({ field: 'nozzleMm', message: `A nozzle is between ${MIN_NOZZLE_MM} and ${MAX_NOZZLE_MM} mm.` });
    }
  }

  if (tech !== null && !TECHNOLOGIES.includes(tech)) {
    issues.push({ field: 'tech', message: `Unknown technology "${tech}".` });
  }

  if (issues.length) throw new DomainValidationError(issues);

  const label = displayName?.trim() || [brand, model].filter(Boolean).join(' ') || printerId;

  return Object.freeze({
    id,
    printerId,
    displayName: label,
    brand,
    model,
    tech,
    nozzleMm: nozzleValue,
    quantity: quantityValue,
    position,

    /** Three A1s are three machines, which is what the profile counter shows. */
    machineCount: () => quantityValue,

    /** Two rows are the same configuration only if the nozzle matches too. */
    isSameConfigurationAs: (other) =>
      other?.printerId === printerId && (other?.nozzleMm ?? null) === nozzleValue,
  });
}

/** Total machines across every row, counting quantities. */
export function countMachines(printers = []) {
  return printers.reduce((total, printer) => total + (printer.quantity ?? 1), 0);
}
