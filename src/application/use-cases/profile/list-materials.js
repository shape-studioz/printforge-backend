/** The filaments and resins on someone's profile. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeListMaterials({ userRepository }) {
  return withDomainErrors(async function listMaterials({ userId }) {
    const rows = await userRepository.listMaterials(userId);
    return rows.map(userMapper.toApiUserMaterial);
  });
}
