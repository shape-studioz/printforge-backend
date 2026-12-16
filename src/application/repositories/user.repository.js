/**
 * Everything a use case may ask about people.
 *
 * Phrased in the domain's words — `findByEmail`, `softDelete` — not the database's.
 * Nothing here mentions SQL, a row, a column or a transaction; swapping Postgres for
 * something else means writing a new adapter, not touching a use case.
 */
import { definePort } from './define-port.js';

export const UserRepositoryPort = definePort('UserRepository', [
  // Identity
  'findById',
  'findPrincipal',
  'findByEmail',
  'findByGoogleSubject',
  'create',
  'isUsernameTaken',
  'linkGoogleIdentity',
  'setPasswordHash',
  'getPasswordHash',
  'markEmailVerified',
  'touchLastSeen',

  // Profile
  'findProfileById',
  'findPublicProfileById',
  'searchPeople',
  'updateProfile',
  'setOnboardingStep',
  'completeOnboarding',
  'softDelete',

  // Owned machines
  'listOwnedPrinters',
  'addOwnedPrinter',
  'updateOwnedPrinter',
  'removeOwnedPrinter',
  'listOwnedTechnologies',

  // Filaments and interests
  'listMaterials',
  'replaceMaterials',
  'retainMaterialsForTechnologies',
  'listInterests',
  'replaceInterests',

  // Moderation
  'suspend',
  'unsuspend',
  'liftExpiredSuspensions',

  // Counters
  'getStats',
  'bumpStats',
]);
