/**
 * Everything about a person, as SQL.
 *
 * SQL only. No rules, no branching on business state, no HTTP. Factory style, matching
 * the Salesmate `data-access` layer: the query functions are injected, so a test can
 * hand in a fake and a caller already inside a transaction gets that transaction's
 * client without this file knowing about either.
 */
import { query, queryOne, queryMany } from '../pool.js';

/**
 * The column list every "a user" response is built from. Kept in one place so a new
 * column is added once. `has_password` / `has_google_identity` are computed rather than
 * selected raw: the mapper needs to know whether an account has credentials, and that
 * is not a reason to lift a hash out of the database.
 */
export const USER_COLUMNS = `
  id, email, display_name, username, bio, photo_url, photo_media_id, mobile, location,
  gender, user_type, experience_level, is_private, role, status, email_verified_at,
  onboarding_step, onboarding_completed_at, last_seen_at, created_at, updated_at,
  (password_hash IS NOT NULL) AS has_password,
  (google_sub IS NOT NULL)    AS has_google_identity
`;

const USER_COLUMNS_PREFIXED = USER_COLUMNS.split(',')
  .map((c) => c.trim())
  .map((c) => (c.startsWith('(') ? c.replace(/password_hash|google_sub/g, 'u.$&') : `u.${c}`))
  .join(', ');

export function makeUserDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    // ── Identity ──────────────────────────────────────────────────────────────

    async findByEmail(email) {
      return one(
        `SELECT ${USER_COLUMNS}
           FROM public.users
          WHERE email = $1 AND status <> 'deleted'`,
        [email],
      );
    },

    async findById(id) {
      return one(`SELECT ${USER_COLUMNS} FROM public.users WHERE id = $1 AND status <> 'deleted'`, [id]);
    },

    async findByGoogleSubject(sub) {
      return one(
        `SELECT ${USER_COLUMNS}
           FROM public.users
          WHERE google_sub = $1 AND status <> 'deleted'`,
        [sub],
      );
    },

    /** The stored hash, read on its own so it never travels with a profile row. */
    async getPasswordHash(id) {
      const row = await one(`SELECT password_hash FROM public.users WHERE id = $1 AND status <> 'deleted'`, [id]);
      return row?.password_hash ?? null;
    },

    async getPasswordHashByEmail(email) {
      const row = await one(`SELECT id, password_hash FROM public.users WHERE email = $1 AND status <> 'deleted'`, [
        email,
      ]);
      return row ?? null;
    },

    /**
     * The one query the authentication middleware runs, per request.
     *
     * The session row is joined rather than trusted from the token: that is what makes
     * "sign out of all devices" and account suspension take effect immediately instead
     * of whenever the 15-minute access token happens to expire.
     */
    async findPrincipal({ userId, sessionId }) {
      return one(
        `SELECT u.id,
                u.email,
                u.display_name,
                u.username,
                u.role,
                u.status,
                u.onboarding_completed_at,
                u.last_seen_at,
                s.id            AS session_id,
                s.revoked_at    AS session_revoked_at,
                s.expires_at    AS session_expires_at
           FROM public.users u
           JOIN public.user_sessions s ON s.user_id = u.id AND s.id = $2
          WHERE u.id = $1`,
        [userId, sessionId],
      );
    },

    /**
     * Creates the account and its counters row in one statement.
     *
     * The stats row is part of the insert rather than a follow-up call so it cannot be
     * skipped by a caller that forgets: every read of a profile then joins a row that is
     * guaranteed to exist, with no "missing row" branch anywhere above this line.
     */
    async create({ email, passwordHash, googleSub, displayName, username, photoUrl, mobile, emailVerifiedAt }) {
      return one(
        `WITH new_user AS (
           INSERT INTO public.users
             (email, password_hash, google_sub, display_name, username, photo_url, mobile, email_verified_at,
              onboarding_step)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'role')
           RETURNING *
         ), new_stats AS (
           INSERT INTO public.user_stats (user_id)
           SELECT id FROM new_user
           ON CONFLICT (user_id) DO NOTHING
         )
         SELECT ${USER_COLUMNS} FROM new_user`,
        [
          email,
          passwordHash ?? null,
          googleSub ?? null,
          displayName,
          username ?? null,
          photoUrl ?? null,
          mobile ?? null,
          emailVerifiedAt ?? null,
        ],
      );
    },

    /** Links a Google identity onto an account that was created with a password. */
    async linkGoogleIdentity({ userId, googleSub, photoUrl }) {
      return one(
        `UPDATE public.users
            SET google_sub = $2,
                photo_url  = COALESCE(photo_url, $3),
                email_verified_at = COALESCE(email_verified_at, now()),
                updated_at = now()
          WHERE id = $1
          RETURNING ${USER_COLUMNS}`,
        [userId, googleSub, photoUrl ?? null],
      );
    },

    async setPasswordHash(userId, passwordHash) {
      return one('UPDATE public.users SET password_hash = $2, updated_at = now() WHERE id = $1 RETURNING id', [
        userId,
        passwordHash,
      ]);
    },

    async markEmailVerified(userId) {
      return one(
        `UPDATE public.users
            SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
          WHERE id = $1
          RETURNING ${USER_COLUMNS}`,
        [userId],
      );
    },

    async touchLastSeen(userId) {
      return run('UPDATE public.users SET last_seen_at = now() WHERE id = $1', [userId]);
    },

    async isUsernameTaken(username, exceptUserId = null) {
      const row = await one(
        'SELECT 1 AS taken FROM public.users WHERE username = $1 AND ($2::UUID IS NULL OR id <> $2)',
        [username, exceptUserId],
      );
      return Boolean(row);
    },

    // ── Profile ───────────────────────────────────────────────────────────────

    /**
     * The whole profile in one round trip.
     *
     * The three child collections are aggregated as JSON in the same statement rather
     * than fetched separately: `GET /me` is the first call the app makes after launch
     * and four sequential queries there is four network round trips of startup latency.
     */
    async findProfileById(userId) {
      return one(
        `SELECT ${USER_COLUMNS_PREFIXED},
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

    /**
     * People search, by display name or handle.
     *
     * Ranked by prefix match first, then by followers: typing "cre" should surface
     * `creality_official` above someone whose bio merely mentions it. Blocked people in
     * either direction are dropped, so a search box cannot be used to keep an eye on
     * someone who blocked you.
     */
    async searchPeople({ q, viewerId = null, limit = 21, cursor = null }) {
      const term = String(q ?? '').trim();
      if (!term) return [];

      const values = [term, viewerId];
      const where = [
        "u.status = 'active'",
        'u.deleted_at IS NULL',
        "(u.display_name ILIKE '%' || $1 || '%' OR u.username ILIKE '%' || $1 || '%')",
        `($2::UUID IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.user_blocks b
             WHERE (b.blocker_id = $2::UUID AND b.blocked_id = u.id)
                OR (b.blocker_id = u.id AND b.blocked_id = $2::UUID)))`,
      ];

      // The ordering key, repeated so the cursor can compare against the same thing the
      // ORDER BY sorts on.
      const prefix = "(u.username ILIKE $1 || '%' OR u.display_name ILIKE $1 || '%')";
      const followers = 'COALESCE(s.followers, 0)';

      if (cursor) {
        values.push(cursor.prefix, cursor.followers, cursor.id);
        const n = values.length;
        where.push(
          `(${prefix}::BOOLEAN, ${followers}, u.id) < ($${n - 2}::BOOLEAN, $${n - 1}::BIGINT, $${n}::UUID)`,
        );
      }
      values.push(limit);

      return many(
        `SELECT u.id, u.display_name, u.username, u.photo_url, u.bio, u.user_type, u.experience_level, u.is_private,
                COALESCE(s.followers, 0) AS stat_followers,
                (COALESCE(s.questions, 0) + COALESCE(s.showcases, 0)) AS stat_posts,
                ${prefix} AS prefix_match,
                (vf.follower_id IS NOT NULL) AS viewer_following,
                (vr.requester_id IS NOT NULL) AS viewer_requested
           FROM public.users u
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $2::UUID AND vf.followee_id = u.id
           LEFT JOIN public.follow_requests vr ON vr.requester_id = $2::UUID AND vr.target_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY ${prefix} DESC, ${followers} DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async findPublicProfileById(userId, viewerId = null) {
      return one(
        `SELECT u.id, u.display_name, u.username, u.bio, u.photo_url, u.location,
                u.user_type, u.experience_level, u.is_private, u.created_at,
                COALESCE(s.questions, 0) AS stat_questions,
                COALESCE(s.answers, 0)   AS stat_answers,
                COALESCE(s.showcases, 0) AS stat_showcases,
                COALESCE(s.accepted, 0)  AS stat_accepted,
                COALESCE(s.prints, 0)    AS stat_prints,
                COALESCE(s.followers, 0) AS stat_followers,
                COALESCE(s.following, 0) AS stat_following,
                COALESCE(p.printers, '[]'::JSONB) AS printers,
                $2::UUID IS NOT NULL AND $2 = u.id AS is_self,
                EXISTS (SELECT 1 FROM public.follows f
                         WHERE f.follower_id = $2::UUID AND f.followee_id = u.id) AS viewer_following,
                EXISTS (SELECT 1 FROM public.follow_requests fr
                         WHERE fr.requester_id = $2::UUID AND fr.target_id = u.id) AS viewer_requested,
                EXISTS (SELECT 1 FROM public.user_blocks b
                         WHERE b.blocker_id = $2::UUID AND b.blocked_id = u.id) AS viewer_blocked,
                EXISTS (SELECT 1 FROM public.user_blocks b
                         WHERE b.blocker_id = u.id AND b.blocked_id = $2::UUID) AS blocked_viewer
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
        isPrivate: 'is_private',
      };

      const sets = [];
      const values = [userId];

      for (const [key, column] of Object.entries(allowed)) {
        if (!(key in fields)) continue;
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }

      if (sets.length === 0) return this.findProfileById(userId);

      sets.push('updated_at = now()');
      await run(`UPDATE public.users SET ${sets.join(', ')} WHERE id = $1`, values);
      return this.findProfileById(userId);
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
    async softDelete(userId) {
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

    async listOwnedPrinters(userId) {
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

    async addOwnedPrinter({ userId, printerId, displayName, nozzleMm, quantity }) {
      return one(
        `INSERT INTO public.user_printers (user_id, printer_id, display_name, nozzle_mm, quantity, position)
         VALUES ($1, $2, $3, $4, $5,
                 COALESCE((SELECT MAX(position) + 1 FROM public.user_printers WHERE user_id = $1), 0))
         RETURNING id`,
        [userId, printerId, displayName ?? null, nozzleMm ?? null, quantity ?? 1],
      );
    },

    async updateOwnedPrinter({ userId, rowId, quantity, nozzleMm, displayName }) {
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

    async removeOwnedPrinter({ userId, rowId }) {
      const result = await run('DELETE FROM public.user_printers WHERE id = $2 AND user_id = $1', [userId, rowId]);
      return result.rowCount;
    },

    /** The technologies this person owns — what the material list is filtered down to. */
    async listOwnedTechnologies(userId) {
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

    /**
     * Shut an account, with a reason and an end date.
     *
     * The reason is stored because "your account is suspended" with no explanation is
     * indistinguishable from a bug, and because the moderator reading the account in six
     * weeks is usually not the one who closed it.
     */
    async suspend({ userId, until = null, reason = null, moderatorId = null }) {
      return one(
        `UPDATE public.users
            SET status = 'suspended',
                suspended_at = now(),
                suspended_until = $2,
                suspended_reason = $3,
                suspended_by = $4,
                updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL AND status <> 'deleted'
          RETURNING id, username, display_name, status, suspended_at, suspended_until, suspended_reason`,
        [userId, until, reason, moderatorId],
      );
    },

    async unsuspend({ userId }) {
      return one(
        `UPDATE public.users
            SET status = 'active',
                suspended_at = NULL,
                suspended_until = NULL,
                suspended_reason = NULL,
                suspended_by = NULL,
                updated_at = now()
          WHERE id = $1 AND status = 'suspended'
          RETURNING id, username, display_name, status, suspended_at, suspended_until, suspended_reason`,
        [userId],
      );
    },

    /**
     * Timed suspensions end on their own.
     *
     * Run by the cron rather than checked at sign-in, so that an account whose ban has
     * expired reads as active everywhere — including to the moderator looking at the
     * list — and not only to whoever next tries to log into it.
     */
    async liftExpiredSuspensions({ now }) {
      const { rows } = await run(
        `UPDATE public.users
            SET status = 'active',
                suspended_at = NULL,
                suspended_until = NULL,
                suspended_reason = NULL,
                suspended_by = NULL,
                updated_at = now()
          WHERE status = 'suspended'
            AND suspended_until IS NOT NULL
            AND suspended_until <= $1
          RETURNING id`,
        [now],
      );
      return rows.length;
    },

    async getStats(userId) {
      return one('SELECT * FROM public.user_stats WHERE user_id = $1', [userId]);
    },
  };
}

export const userDb = makeUserDb();
