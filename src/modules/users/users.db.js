/**
 * Profile data access: the user row, their machines, materials, interests and counters.
 */
import { query, queryOne, queryMany } from '../../db/pool.js';
import { USER_COLUMNS } from '../auth/auth.db.js';

export function makeUsersDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    /**
     * The whole profile in one round trip.
     *
     * The three child collections are aggregated as JSON in the same statement rather
     * than fetched separately: `GET /me` is the first call the app makes after launch
     * and four sequential queries there is four network round trips of startup latency.
     */
    async fullProfile(userId) {
      return one(
        `SELECT ${USER_COLUMNS.split(',').map((c) => `u.${c.trim()}`).join(', ')},
                COALESCE(s.questions, 0)  AS stat_questions,
                COALESCE(s.answers, 0)    AS stat_answers,
                COALESCE(s.showcases, 0)  AS stat_showcases,
                COALESCE(s.accepted, 0)   AS stat_accepted,
                COALESCE(s.prints, 0)     AS stat_prints,
                COALESCE(s.followers, 0)  AS stat_followers,
                COALESCE(s.following, 0)  AS stat_following,
                COALESCE(p.printers, '[]'::JSONB)   AS printers,
                COALESCE(m.materials, '[]'::JSONB)  AS materials,
                COALESCE(i.interests, '[]'::JSONB)  AS interests
           FROM public.users u
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN LATERAL (
             SELECT jsonb_agg(
                      jsonb_build_object(
                        'id', up.id,
                        'printerId', up.printer_id,
                        'displayName', COALESCE(up.display_name, pm.brand || ' ' || pm.model),
                        'brand', pm.brand,
                        'model', pm.model,
                        'tech', pm.tech,
                        'nozzleMm', up.nozzle_mm,
                        'quantity', up.quantity
                      ) ORDER BY up.position, up.created_at
                    ) AS printers
               FROM public.user_printers up
               JOIN public.printer_models pm ON pm.id = up.printer_id
              WHERE up.user_id = u.id
           ) p ON true
           LEFT JOIN LATERAL (
             SELECT jsonb_agg(
                      jsonb_build_object(
                        'id', mat.id, 'name', mat.name, 'technology', mat.technology
                      ) ORDER BY mat.sort_order
                    ) AS materials
               FROM public.user_materials um
               JOIN public.materials mat ON mat.id = um.material_id
              WHERE um.user_id = u.id
           ) m ON true
           LEFT JOIN LATERAL (
             SELECT jsonb_agg(ui.interest ORDER BY ui.interest) AS interests
               FROM public.user_interests ui
              WHERE ui.user_id = u.id
           ) i ON true
          WHERE u.id = $1 AND u.status <> 'deleted'`,
        [userId],
      );
    },

    async publicProfile(userId, viewerId = null) {
      return one(
        `SELECT u.id, u.display_name, u.username, u.bio, u.photo_url, u.location,
                u.user_type, u.experience_level, u.created_at,
                COALESCE(s.questions, 0) AS stat_questions,
                COALESCE(s.answers, 0)   AS stat_answers,
                COALESCE(s.showcases, 0) AS stat_showcases,
                COALESCE(s.accepted, 0)  AS stat_accepted,
                COALESCE(s.prints, 0)    AS stat_prints,
                COALESCE(s.followers, 0) AS stat_followers,
                COALESCE(s.following, 0) AS stat_following,
                COALESCE(p.printers, '[]'::JSONB) AS printers,
                $2::UUID IS NOT NULL AND $2 = u.id AS is_self
           FROM public.users u
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN LATERAL (
             SELECT jsonb_agg(
                      jsonb_build_object(
                        'id', up.id,
                        'printerId', up.printer_id,
                        'displayName', COALESCE(up.display_name, pm.brand || ' ' || pm.model),
                        'tech', pm.tech,
                        'quantity', up.quantity
                      ) ORDER BY up.position, up.created_at
                    ) AS printers
               FROM public.user_printers up
               JOIN public.printer_models pm ON pm.id = up.printer_id
              WHERE up.user_id = u.id
           ) p ON true
          WHERE u.id = $1 AND u.status = 'active'`,
        [userId, viewerId],
      );
    },

    /**
     * Patch. Only the keys present in `fields` are touched, so a PATCH that sends one
     * field cannot blank the rest — the usual way a profile editor eats someone's bio.
     */
    async updateProfile(userId, fields) {
      const allowed = {
        displayName: 'display_name',
        username: 'username',
        bio: 'bio',
        location: 'location',
        mobile: 'mobile',
        gender: 'gender',
        userType: 'user_type',
        experience: 'experience_level',
        photoUrl: 'photo_url',
        photoMediaId: 'photo_media_id',
      };

      const sets = [];
      const values = [userId];

      for (const [key, column] of Object.entries(allowed)) {
        if (!(key in fields)) continue;
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }

      if (sets.length === 0) return this.fullProfile(userId);

      sets.push('updated_at = now()');
      await run(`UPDATE public.users SET ${sets.join(', ')} WHERE id = $1`, values);
      return this.fullProfile(userId);
    },

    async setOnboardingStep(userId, step) {
      return one(
        `UPDATE public.users SET onboarding_step = $2, updated_at = now()
          WHERE id = $1
          RETURNING id, onboarding_step, onboarding_completed_at`,
        [userId, step],
      );
    },

    async completeOnboarding(userId) {
      return one(
        `UPDATE public.users
            SET onboarding_step = 'done',
                onboarding_completed_at = COALESCE(onboarding_completed_at, now()),
                updated_at = now()
          WHERE id = $1
          RETURNING id, onboarding_step, onboarding_completed_at`,
        [userId],
      );
    },

    /**
     * Soft delete. The row stays so threads keep their author, but the identifying
     * columns are released: the email and username become available again, and nothing
     * personal is left behind.
     */
    async softDeleteAccount(userId) {
      return one(
        `UPDATE public.users
            SET status       = 'deleted',
                deleted_at   = now(),
                email        = 'deleted+' || id::TEXT || '@printforge.invalid',
                username     = NULL,
                display_name = 'Deleted account',
                bio          = '',
                mobile       = NULL,
                location     = '',
                gender       = NULL,
                photo_url    = NULL,
                photo_media_id = NULL,
                password_hash  = NULL,
                google_sub     = NULL,
                updated_at   = now()
          WHERE id = $1 AND status <> 'deleted'
          RETURNING id`,
        [userId],
      );
    },

    // ── Owned printers ────────────────────────────────────────────────────────

    async listPrinters(userId) {
      return many(
        `SELECT up.id, up.printer_id, up.display_name, up.nozzle_mm, up.quantity, up.position,
                pm.brand, pm.model, pm.tech, pm.lifecycle
           FROM public.user_printers up
           JOIN public.printer_models pm ON pm.id = up.printer_id
          WHERE up.user_id = $1
          ORDER BY up.position ASC, up.created_at ASC`,
        [userId],
      );
    },

    async addPrinter({ userId, printerId, displayName, nozzleMm, quantity }) {
      return one(
        `INSERT INTO public.user_printers (user_id, printer_id, display_name, nozzle_mm, quantity, position)
         VALUES ($1, $2, $3, $4, $5,
                 COALESCE((SELECT MAX(position) + 1 FROM public.user_printers WHERE user_id = $1), 0))
         RETURNING id`,
        [userId, printerId, displayName ?? null, nozzleMm ?? null, quantity ?? 1],
      );
    },

    async updatePrinter({ userId, rowId, quantity, nozzleMm, displayName }) {
      return one(
        `UPDATE public.user_printers
            SET quantity     = COALESCE($3, quantity),
                nozzle_mm    = COALESCE($4, nozzle_mm),
                display_name = COALESCE($5, display_name),
                updated_at   = now()
          WHERE id = $2 AND user_id = $1
          RETURNING id`,
        [userId, rowId, quantity ?? null, nozzleMm ?? null, displayName ?? null],
      );
    },

    async removePrinter({ userId, rowId }) {
      const result = await run('DELETE FROM public.user_printers WHERE id = $2 AND user_id = $1', [userId, rowId]);
      return result.rowCount;
    },

    /** The technologies this person owns — what the material list is filtered down to. */
    async ownedTechnologies(userId) {
      const rows = await many(
        `SELECT DISTINCT pm.tech
           FROM public.user_printers up
           JOIN public.printer_models pm ON pm.id = up.printer_id
          WHERE up.user_id = $1`,
        [userId],
      );
      return rows.map((r) => r.tech);
    },

    // ── Materials and interests: whole-set replace ────────────────────────────

    /**
     * The chip UI is "here is the complete set", so the write is a replace, not a diff.
     * Both statements run in the caller's transaction, so a failure cannot leave the set
     * half-written.
     */
    async replaceMaterials(userId, materialIds) {
      await run('DELETE FROM public.user_materials WHERE user_id = $1', [userId]);
      if (materialIds.length) {
        await run(
          `INSERT INTO public.user_materials (user_id, material_id)
           SELECT $1, UNNEST($2::TEXT[])
           ON CONFLICT DO NOTHING`,
          [userId, materialIds],
        );
      }
      return this.listMaterials(userId);
    },

    async listMaterials(userId) {
      return many(
        `SELECT m.id, m.name, m.technology, m.category, m.is_abrasive, m.needs_enclosure, m.sort_order
           FROM public.user_materials um
           JOIN public.materials m ON m.id = um.material_id
          WHERE um.user_id = $1
          ORDER BY m.sort_order ASC`,
        [userId],
      );
    },

    async replaceInterests(userId, interests) {
      await run('DELETE FROM public.user_interests WHERE user_id = $1', [userId]);
      if (interests.length) {
        await run(
          `INSERT INTO public.user_interests (user_id, interest)
           SELECT $1, UNNEST($2::TEXT[])
           ON CONFLICT DO NOTHING`,
          [userId, interests],
        );
      }
      return this.listInterests(userId);
    },

    async listInterests(userId) {
      const rows = await many(
        'SELECT interest FROM public.user_interests WHERE user_id = $1 ORDER BY interest',
        [userId],
      );
      return rows.map((r) => r.interest);
    },

    /**
     * Dropping the last resin printer should not leave three resin materials ticked on
     * the profile. Called after a machine is removed.
     */
    async retainMaterialsForTechnologies(userId, technologies) {
      if (!technologies.length) {
        await run('DELETE FROM public.user_materials WHERE user_id = $1', [userId]);
        return;
      }
      await run(
        `DELETE FROM public.user_materials um
          USING public.materials m
          WHERE um.material_id = m.id
            AND um.user_id = $1
            AND NOT (m.technology = ANY($2::TEXT[]))`,
        [userId, technologies],
      );
    },

    // ── Counters ──────────────────────────────────────────────────────────────

    async ensureStatsRow(userId) {
      return run('INSERT INTO public.user_stats (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
    },

    /**
     * Adjusts counters by a delta, e.g. `{ questions: 1 }` or `{ answers: -1 }`.
     * GREATEST(0, …) is a second guard under the CHECK constraint: a double-decrement
     * from a retry should clamp rather than fail the user's action.
     */
    async bumpStats(userId, deltas) {
      const columns = ['questions', 'answers', 'showcases', 'accepted', 'prints', 'followers', 'following'];
      const touched = columns.filter((column) => column in deltas);
      if (!touched.length) return null;

      const values = [userId];
      const sets = [];
      const insertColumns = ['user_id'];
      const insertValues = ['$1'];

      for (const column of touched) {
        values.push(deltas[column]);
        const param = `$${values.length}`;
        // On conflict, the bare column name is the existing row's value.
        sets.push(`${column} = GREATEST(0, public.user_stats.${column} + ${param})`);
        // On insert, the delta is the starting value — otherwise a bump against a user
        // whose stats row is somehow missing would silently count as zero.
        insertColumns.push(column);
        insertValues.push(`GREATEST(0, ${param})`);
      }

      sets.push('updated_at = now()');

      return one(
        `INSERT INTO public.user_stats (${insertColumns.join(', ')})
         VALUES (${insertValues.join(', ')})
         ON CONFLICT (user_id) DO UPDATE SET ${sets.join(', ')}
         RETURNING *`,
        values,
      );
    },

    async stats(userId) {
      return one('SELECT * FROM public.user_stats WHERE user_id = $1', [userId]);
    },
  };
}

export const usersDb = makeUsersDb();
