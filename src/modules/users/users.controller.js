/** HTTP in, HTTP out. */
import { usersService } from './users.service.js';
import { ok, created, noContent } from '../../shared/http/index.js';

export const usersController = {
  async me(req, res) {
    return ok(res, await usersService.me(req.user.id));
  },

  async updateMe(req, res) {
    return ok(res, await usersService.updateProfile(req.user.id, req.body, req));
  },

  async deleteMe(req, res) {
    await usersService.deleteAccount(req.user.id, req);
    return noContent(res);
  },

  async onboarding(req, res) {
    const profile = await usersService.me(req.user.id);
    return ok(res, profile.onboarding);
  },

  async setOnboardingStep(req, res) {
    return ok(res, await usersService.setOnboardingStep(req.user.id, req.body.step));
  },

  async completeOnboarding(req, res) {
    return ok(res, await usersService.completeOnboarding(req.user.id));
  },

  async listPrinters(req, res) {
    return ok(res, await usersService.listPrinters(req.user.id));
  },

  async addPrinter(req, res) {
    return created(res, await usersService.addPrinter(req.user.id, req.body));
  },

  async updatePrinter(req, res) {
    return ok(res, await usersService.updatePrinter(req.user.id, req.params.rowId, req.body));
  },

  async removePrinter(req, res) {
    return ok(res, await usersService.removePrinter(req.user.id, req.params.rowId));
  },

  async listMaterials(req, res) {
    return ok(res, await usersService.listMaterials(req.user.id));
  },

  async replaceMaterials(req, res) {
    return ok(res, await usersService.replaceMaterials(req.user.id, req.body.materialIds));
  },

  async listInterests(req, res) {
    return ok(res, await usersService.listInterests(req.user.id));
  },

  async replaceInterests(req, res) {
    return ok(res, await usersService.replaceInterests(req.user.id, req.body.interests));
  },

  async stats(req, res) {
    return ok(res, await usersService.stats(req.user.id));
  },

  async publicProfile(req, res) {
    return ok(res, await usersService.publicProfile(req.params.id, req.user?.id ?? null));
  },
};
