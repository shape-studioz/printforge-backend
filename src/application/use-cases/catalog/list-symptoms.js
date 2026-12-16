/**
 * The problem taxonomy.
 *
 * Explore renders it as groups, so the grouping happens here rather than in the client:
 * the order of groups is the order of their first symptom's `sortOrder`, which is how
 * the curated CSV encodes priority. Doing it client-side means every client has to
 * rediscover that rule, and one of them will get it wrong.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeListSymptoms({ catalogRepository }) {
  return withDomainErrors(async function listSymptoms({ tech, grouped } = {}) {
    const rows = await catalogRepository.listSymptoms({ technology: tech || null });
    const symptoms = rows.map(catalogMapper.toApiSymptom);
    if (!grouped) return symptoms;

    const groups = new Map();
    for (const symptom of symptoms) {
      if (!groups.has(symptom.group)) groups.set(symptom.group, []);
      groups.get(symptom.group).push(symptom);
    }
    return [...groups.entries()].map(([name, items]) => ({ name, symptoms: items }));
  });
}
