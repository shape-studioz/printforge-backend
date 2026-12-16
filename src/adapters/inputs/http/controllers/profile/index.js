/** `/v1/me` and `/v1/users` controllers. */
import { ok, created, noContent } from '../../format-response.js';

export function makeProfileControllers({ useCases }) {
  return {
    me: async (httpRequest) => ok(await useCases.getMyProfile({ userId: httpRequest.user.id })),

    updateMe: async (httpRequest) =>
      ok(await useCases.updateProfile({ userId: httpRequest.user.id, fields: httpRequest.body }, httpRequest.context)),

    deleteMe: async (httpRequest) => {
      await useCases.deleteAccount({ userId: httpRequest.user.id }, httpRequest.context);
      return noContent();
    },

    onboarding: async (httpRequest) => {
      const profile = await useCases.getMyProfile({ userId: httpRequest.user.id });
      return ok(profile.onboarding);
    },

    setOnboardingStep: async (httpRequest) =>
      ok(await useCases.setOnboardingStep({ userId: httpRequest.user.id, step: httpRequest.body.step })),

    completeOnboarding: async (httpRequest) => ok(await useCases.completeOnboarding({ userId: httpRequest.user.id })),

    listPrinters: async (httpRequest) => ok(await useCases.listOwnedPrinters({ userId: httpRequest.user.id })),

    addPrinter: async (httpRequest) =>
      created(await useCases.addOwnedPrinter({ userId: httpRequest.user.id, ...httpRequest.body })),

    updatePrinter: async (httpRequest) =>
      ok(
        await useCases.updateOwnedPrinter({
          userId: httpRequest.user.id,
          rowId: httpRequest.params.rowId,
          fields: httpRequest.body,
        }),
      ),

    removePrinter: async (httpRequest) =>
      ok(await useCases.removeOwnedPrinter({ userId: httpRequest.user.id, rowId: httpRequest.params.rowId })),

    listMaterials: async (httpRequest) => ok(await useCases.listMaterials({ userId: httpRequest.user.id })),

    replaceMaterials: async (httpRequest) =>
      ok(await useCases.replaceMaterials({ userId: httpRequest.user.id, materialIds: httpRequest.body.materialIds })),

    listInterests: async (httpRequest) => ok(await useCases.listInterests({ userId: httpRequest.user.id })),

    replaceInterests: async (httpRequest) =>
      ok(await useCases.replaceInterests({ userId: httpRequest.user.id, interests: httpRequest.body.interests })),

    stats: async (httpRequest) => ok(await useCases.getStats({ userId: httpRequest.user.id })),

    publicProfile: async (httpRequest) =>
      ok(await useCases.getPublicProfile({ userId: httpRequest.params.id, viewerId: httpRequest.user?.id ?? null })),
  };
}
