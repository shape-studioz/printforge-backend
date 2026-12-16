/**
 * Set the complete list of filaments.
 *
 * The chip UI is "here is the whole set", so the write is a replace, not a diff. Every
 * id is checked against the catalog first and *all* the unknown ones are reported at
 * once — telling someone about one bad id at a time is how a five-chip selection takes
 * five round trips to fix.
 */
import { ValidationError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeReplaceMaterials({ userRepository, catalogRepository, transaction }) {
  return withDomainErrors(async function replaceMaterials({ userId, materialIds }) {
    const unique = [...new Set(materialIds)];

    if (unique.length) {
      const known = await catalogRepository.findMaterialsByIds(unique);
      const knownIds = new Set(known.map((m) => m.id));
      const unknown = unique.filter((id) => !knownIds.has(id));
      if (unknown.length) {
        throw new ValidationError(
          unknown.map((id) => ({ field: 'materialIds', message: `Unknown material "${id}".` })),
        );
      }
    }

    const rows = await transaction.run(() => userRepository.replaceMaterials(userId, unique));
    return rows.map(userMapper.toApiUserMaterial);
  });
}
