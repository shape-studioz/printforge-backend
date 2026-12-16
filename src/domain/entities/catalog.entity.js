/**
 * The three catalog rows: a printer model, a material, a symptom.
 *
 * They share a file because they share one property: the id is a human-readable slug
 * that the Android app already ships in its bundled CSVs, so the app's offline fallback
 * and the API refer to the same machine without a mapping table.
 *
 * `searchIndex` is built here, not in the seed script, because the exact normalisation
 * is a domain rule: if it drifts from `Csv.normalise` in the app, a search typed on the
 * phone returns different machines than the same search against the API, and nobody
 * would guess why.
 */
import { DomainError } from '../errors.js';
import { Lifecycle, LIFECYCLES } from '../constants/catalog.js';
import { normaliseTechnology } from '../constants/technology.js';

export function makePrinterModel({ id, brand, model, tech, lifecycle = Lifecycle.UNKNOWN, aliases = [] } = {}) {
  if (!id) throw new DomainError('A printer needs an id.', 'PRINTER_ID_REQUIRED');

  const aliasList = Object.freeze([...aliases].map((a) => String(a).trim()).filter(Boolean));
  const lifecycleValue = LIFECYCLES.includes(lifecycle) ? lifecycle : Lifecycle.UNKNOWN;

  return Object.freeze({
    id,
    brand,
    model,
    tech: normaliseTechnology(tech),
    lifecycle: lifecycleValue,
    aliases: aliasList,

    displayName: () => `${brand} ${model}`,
    searchIndex: () => normaliseSearch([brand, model, ...aliasList].join(' ')),
  });
}

export function makeMaterial({
  id, name, technology, category = 'standard',
  isAbrasive = false, needsEnclosure = false, sortOrder = 1000,
} = {}) {
  if (!id) throw new DomainError('A material needs an id.', 'MATERIAL_ID_REQUIRED');

  return Object.freeze({
    id,
    name,
    technology: normaliseTechnology(technology),
    category,
    isAbrasive: Boolean(isAbrasive),
    needsEnclosure: Boolean(needsEnclosure),
    sortOrder: Number(sortOrder) || 1000,

    /** Abrasive filament eats a brass nozzle — worth warning about in the composer. */
    requiresHardenedNozzle: () => Boolean(isAbrasive),
  });
}

export function makeSymptom({ id, group, label, technology, sortOrder = 1000 } = {}) {
  if (!id) throw new DomainError('A symptom needs an id.', 'SYMPTOM_ID_REQUIRED');

  return Object.freeze({
    id,
    group,
    label,
    technology: normaliseTechnology(technology),
    sortOrder: Number(sortOrder) || 1000,
  });
}

/**
 * The exact normalisation the Android app applies in `Csv.normalise`
 * (`data/csv/Csv.kt`): hyphens, underscores and tabs become spaces, runs of space
 * collapse, everything lowercases.
 *
 * It has to match character for character. A unit test pins it.
 */
export function normaliseSearch(raw) {
  let out = '';
  let lastWasSpace = true;
  for (const ch of String(raw)) {
    const c = ch === '-' || ch === '_' || ch === ' ' || ch === '\t' ? ' ' : ch.toLowerCase();
    if (c === ' ') {
      if (!lastWasSpace) out += ' ';
      lastWasSpace = true;
    } else {
      out += c;
      lastWasSpace = false;
    }
  }
  return out.trim();
}

/**
 * Prefix matches rank above mid-string ones: typing "a1" should surface the Bambu A1
 * before the Halot One, which also contains "a1". Same rule as the app's local search,
 * so results do not reshuffle when the client switches from its CSV to the API.
 */
export function searchRank(searchIndex, needle) {
  if (!needle) return 2;
  const at = searchIndex.indexOf(needle);
  if (at < 0) return 3;
  return at === 0 || searchIndex[at - 1] === ' ' ? 0 : 1;
}
