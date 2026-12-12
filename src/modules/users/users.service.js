/**
 * Profile and onboarding rules.
 *
 * The onboarding piece is the one that matters for the app: today every answer a person
 * gives during setup lives in an in-memory `OnboardingState` and only three booleans
 * reach DataStore, so killing the app mid-setup loses the printers, materials and
 * interests they picked. Here each step is written as it completes, and `GET /me`
 * returns where they were — setup resumes, on this device or another one.
 */
import { usersDb } from './users.db.js';
import { catalogDb } from '../catalog/catalog.db.js';
import {
  serialiseOwnProfile,
  serialisePublicProfile,
  serialiseOwnedPrinter,
  serialiseMaterialRow,
  ONBOARDING_STEPS,
} from './users.schema.js';
import { NotFoundError, ConflictError, BadRequestError, ValidationError } from '../../shared/errors/index.js';
import { withTransaction } from '../../db/pool.js';
import { recordAudit, AuditAction } from '../../shared/audit/index.js';
import { authDb } from '../auth/auth.db.js';

const MAX_PRINTER_ROWS = 50;

export function makeUsersService({ db = usersDb, catalog = catalogDb, auth = authDb } = {}) {
  return {
    async me(userId) {
      const row = await db.fullProfile(userId);
      if (!row) throw new NotFoundError('Account');
      return serialiseOwnProfile(row);
    },

    async publicProfile(userId, viewerId = null) {
      const row = await db.publicProfile(userId, viewerId);
      if (!row) throw new NotFoundError('User');
      // `following` is filled in by the follows module in phase 5; until then nobody
      // follows anybody and the field is honestly false rather than absent.
      return serialisePublicProfile(row, { following: false });
    },

    async updateProfile(userId, fields, req) {
      if (fields.username) {
        const taken = await auth.usernameTaken(fields.username, userId);
        if (taken) throw new ConflictError('That username is taken.', 'USERNAME_TAKEN');
      }

      const updated = await db.updateProfile(userId, fields);
      await recordAudit({
        action: AuditAction.PROFILE_UPDATED,
        actorId: userId,
        entityType: 'user',
        entityId: userId,
        data: { fields: Object.keys(fields) },
        req,
      });
      return serialiseOwnProfile(updated);
    },

    async setOnboardingStep(userId, step) {
      const row = await db.setOnboardingStep(userId, step);
      if (!row) throw new NotFoundError('Account');
      return { step: row.onboarding_step, completed: Boolean(row.onboarding_completed_at) };
    },

    /**
     * Finishing setup is checked, not taken on trust: the client could be an old build
     * or a script, and an account that reaches the feed with no role and no machines
     * produces an empty, broken-looking Home.
     */
    async completeOnboarding(userId) {
      const profile = await db.fullProfile(userId);
      if (!profile) throw new NotFoundError('Account');

      const missing = [];
      if (!profile.user_type) missing.push({ field: 'userType', message: 'Pick whether you own a printer.' });
      if (!profile.experience_level) missing.push({ field: 'experience', message: 'Pick an experience level.' });
      // Only an owner has to list machines — an explorer joins without one, which is the
      // whole point of the two roles on the Role screen.
      if (profile.user_type === 'owner' && (profile.printers ?? []).length === 0) {
        missing.push({ field: 'printers', message: 'Add at least one printer.' });
      }

      if (missing.length) throw new ValidationError(missing, 'Setup is not finished yet.');

      const row = await db.completeOnboarding(userId);
      return { step: row.onboarding_step, completed: Boolean(row.onboarding_completed_at) };
    },

    async deleteAccount(userId, req) {
      await withTransaction(async () => {
        const deleted = await db.softDeleteAccount(userId);
        if (!deleted) throw new NotFoundError('Account');
        // Every device loses access in the same transaction that anonymises the row.
        await auth.revokeAllForUser(userId, 'account_deleted');
      });
      await recordAudit({ action: AuditAction.ACCOUNT_DELETED, actorId: userId, entityType: 'user', entityId: userId, req });
    },

    // ── Machines ──────────────────────────────────────────────────────────────

    async listPrinters(userId) {
      const rows = await db.listPrinters(userId);
      return rows.map(serialiseOwnedPrinter);
    },

    /**
     * Adding the same model twice is "add another" — a second row, not a quantity bump —
     * because an A1 with a 0.4 nozzle and an A1 with a 0.6 are different machines to
     * whoever is answering your question. The app already behaves this way.
     */
    async addPrinter(userId, { printerId, displayName, nozzleMm, quantity }) {
      const printer = await catalog.printerById(printerId);
      if (!printer || !printer.is_active) throw new NotFoundError('Printer');

      const existing = await db.listPrinters(userId);
      if (existing.length >= MAX_PRINTER_ROWS) {
        throw new BadRequestError(`You can list up to ${MAX_PRINTER_ROWS} machines.`, 'TOO_MANY_PRINTERS');
      }

      await db.addPrinter({ userId, printerId, displayName, nozzleMm, quantity });
      return this.listPrinters(userId);
    },

    async updatePrinter(userId, rowId, fields) {
      const updated = await db.updatePrinter({ userId, rowId, ...fields });
      if (!updated) throw new NotFoundError('Machine');
      return this.listPrinters(userId);
    },

    /**
     * Removing the last resin machine also drops the resin filaments from the profile.
     * Otherwise someone who sold their Saturn keeps answering as if they print resin,
     * and the Home "fixes for your filament" strip keeps suggesting resin fixes.
     */
    async removePrinter(userId, rowId) {
      return withTransaction(async () => {
        const removed = await db.removePrinter({ userId, rowId });
        if (!removed) throw new NotFoundError('Machine');

        const technologies = await db.ownedTechnologies(userId);
        await db.retainMaterialsForTechnologies(userId, technologies);

        const rows = await db.listPrinters(userId);
        return rows.map(serialiseOwnedPrinter);
      });
    },

    // ── Materials and interests ───────────────────────────────────────────────

    async replaceMaterials(userId, materialIds) {
      const unique = [...new Set(materialIds)];

      if (unique.length) {
        const known = await catalog.materialsByIds(unique);
        const knownIds = new Set(known.map((m) => m.id));
        const unknown = unique.filter((id) => !knownIds.has(id));
        if (unknown.length) {
          throw new ValidationError(
            unknown.map((id) => ({ field: 'materialIds', message: `Unknown material "${id}".` })),
          );
        }
      }

      const rows = await withTransaction(() => db.replaceMaterials(userId, unique));
      return rows.map(serialiseMaterialRow);
    },

    async listMaterials(userId) {
      const rows = await db.listMaterials(userId);
      return rows.map(serialiseMaterialRow);
    },

    async replaceInterests(userId, interests) {
      const unique = [...new Set(interests)];
      return withTransaction(() => db.replaceInterests(userId, unique));
    },

    async listInterests(userId) {
      return db.listInterests(userId);
    },

    async stats(userId) {
      const row = await db.stats(userId);
      if (!row) throw new NotFoundError('Account');
      return {
        questions: row.questions,
        answers: row.answers,
        showcases: row.showcases,
        accepted: row.accepted,
        prints: row.prints,
        followers: row.followers,
        following: row.following,
      };
    },

    /** Exposed so other modules can keep counters right inside their own transactions. */
    bumpStats: (userId, deltas) => db.bumpStats(userId, deltas),

    nextOnboardingStep(current) {
      const index = ONBOARDING_STEPS.indexOf(current);
      return index < 0 || index === ONBOARDING_STEPS.length - 1 ? 'done' : ONBOARDING_STEPS[index + 1];
    },
  };
}

export const usersService = makeUsersService();
