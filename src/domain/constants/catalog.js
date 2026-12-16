/** How much faith to put in a catalog row. Surfaced only as a quiet label. */

export const Lifecycle = Object.freeze({
  CURRENT: 'current',
  LEGACY: 'legacy',
  COMMUNITY: 'community',
  UNKNOWN: 'unknown',
});

export const LIFECYCLES = Object.values(Lifecycle);

export const Catalog = Object.freeze({
  PRINTERS: 'printers',
  MATERIALS: 'materials',
  SYMPTOMS: 'symptoms',
});

export const CATALOGS = Object.values(Catalog);
