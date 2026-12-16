/**
 * What someone prints for — the chips on the last setup step.
 *
 * Stored snake_case; the app renders "Home & Garden" from `home_and_garden`. Keeping the
 * label out of the stored value is what lets the wording change without a migration.
 */

export const Interest = Object.freeze({
  FUNCTIONAL_PARTS: 'functional_parts',
  MINIATURES: 'miniatures',
  COSPLAY: 'cosplay',
  ENGINEERING: 'engineering',
  ART: 'art',
  PROTOTYPING: 'prototyping',
  RC: 'rc',
  TERRAIN: 'terrain',
  TABLETOP: 'tabletop',
  HOME_AND_GARDEN: 'home_and_garden',
  TOOLS_AND_JIGS: 'tools_and_jigs',
  EDUCATION: 'education',
});

export const INTERESTS = Object.values(Interest);
