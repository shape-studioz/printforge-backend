/** The profile group's composition root. */
import { makeGetMyProfile } from './get-my-profile.js';
import { makeGetPublicProfile } from './get-public-profile.js';
import { makeUpdateProfile } from './update-profile.js';
import { makeSetOnboardingStep } from './set-onboarding-step.js';
import { makeCompleteOnboarding } from './complete-onboarding.js';
import { makeDeleteAccount } from './delete-account.js';
import { makeListOwnedPrinters } from './list-owned-printers.js';
import { makeAddOwnedPrinter } from './add-owned-printer.js';
import { makeUpdateOwnedPrinter } from './update-owned-printer.js';
import { makeRemoveOwnedPrinter } from './remove-owned-printer.js';
import { makeListMaterials } from './list-materials.js';
import { makeReplaceMaterials } from './replace-materials.js';
import { makeListInterests } from './list-interests.js';
import { makeReplaceInterests } from './replace-interests.js';
import { makeGetStats } from './get-stats.js';
import { makeBumpStats } from './bump-stats.js';

export function makeProfileUseCases({
  userRepository,
  followRepository,
  catalogRepository,
  sessionRepository,
  auditRepository,
  mediaRepository,
  storage,
  transaction,
}) {
  const listOwnedPrinters = makeListOwnedPrinters({ userRepository });

  return {
    getMyProfile: makeGetMyProfile({ userRepository }),
    getPublicProfile: makeGetPublicProfile({ userRepository }),
    updateProfile: makeUpdateProfile({
      userRepository,
      followRepository,
      auditRepository,
      mediaRepository,
      storage,
      transaction,
    }),
    setOnboardingStep: makeSetOnboardingStep({ userRepository }),
    completeOnboarding: makeCompleteOnboarding({ userRepository }),
    deleteAccount: makeDeleteAccount({ userRepository, sessionRepository, auditRepository, transaction }),

    listOwnedPrinters,
    addOwnedPrinter: makeAddOwnedPrinter({ userRepository, catalogRepository, listOwnedPrinters }),
    updateOwnedPrinter: makeUpdateOwnedPrinter({ userRepository, listOwnedPrinters }),
    removeOwnedPrinter: makeRemoveOwnedPrinter({ userRepository, transaction }),

    listMaterials: makeListMaterials({ userRepository }),
    replaceMaterials: makeReplaceMaterials({ userRepository, catalogRepository, transaction }),
    listInterests: makeListInterests({ userRepository }),
    replaceInterests: makeReplaceInterests({ userRepository, transaction }),

    getStats: makeGetStats({ userRepository }),
    bumpStats: makeBumpStats({ userRepository }),
  };
}
