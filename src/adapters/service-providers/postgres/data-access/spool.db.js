/** Filament spools and their usage ledger, as SQL. */
import { queryOne, queryMany } from '../pool.js';

const SPOOL_SELECT = `
  s.id, s.user_id, s.material_id, s.brand, s.color_name, s.color_hex, s.diameter_mm,
  s.total_grams, s.remaining_grams, s.cost_cents, s.currency, s.purchased_at, s.opened_at,
  s.finished_at, s.notes, s.created_at, s.updated_at,
  m.name AS material_name
`;

const SPOOL_JOINS = `
  FROM public.filament_spools s
  LEFT JOIN public.materials m ON m.id = s.material_id
`;

export function makeSpoolDb({ one = queryOne, many = queryMany } = {}) {
  return {
    async create(spool) {
      return one(
        `INSERT INTO public.filament_spools
           (user_id, material_id, brand, color_name, color_hex, diameter_mm, total_grams,
            remaining_grams, cost_cents, currency, purchased_at, opened_at, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [
          spool.userId,
          spool.materialId,
          spool.brand,
          spool.colorName,
          spool.colorHex,
          spool.diameterMm,
          spool.totalGrams,
          spool.remainingGrams,
          spool.costCents,
          spool.currency,
          spool.purchasedAt,
          spool.openedAt,
          spool.notes,
        ],
      );
    },

    async findById(id, userId) {
      return one(
        `SELECT ${SPOOL_SELECT} ${SPOOL_JOINS}
          WHERE s.id = $1 AND s.user_id = $2 AND s.deleted_at IS NULL`,
        [id, userId],
      );
    },

    async update(id, userId, fields) {
      const columns = {
        materialId: 'material_id',
        brand: 'brand',
        colorName: 'color_name',
        colorHex: 'color_hex',
        diameterMm: 'diameter_mm',
        totalGrams: 'total_grams',
        costCents: 'cost_cents',
        currency: 'currency',
        purchasedAt: 'purchased_at',
        openedAt: 'opened_at',
        notes: 'notes',
      };

      const values = [id, userId];
      const sets = [];
      for (const [key, column] of Object.entries(columns)) {
        if (!(key in fields)) continue;
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }
      if (!sets.length) return null;
      sets.push('updated_at = now()');

      return one(
        `UPDATE public.filament_spools SET ${sets.join(', ')}
          WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        values,
      );
    },

    async softDelete(id, userId) {
      return one(
        `UPDATE public.filament_spools SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        [id, userId],
      );
    },

    /** The shelf. `open` and `finished` are the two questions anyone actually asks of it. */
    async list({ userId, filter = 'all', materialId = null, limit, cursor = null }) {
      const values = [userId];
      const where = ['s.user_id = $1', 's.deleted_at IS NULL'];

      if (filter === 'open') where.push('s.remaining_grams > 0 AND s.finished_at IS NULL');
      if (filter === 'finished') where.push('(s.remaining_grams <= 0 OR s.finished_at IS NOT NULL)');

      if (materialId) {
        values.push(materialId);
        where.push(`s.material_id = $${values.length}`);
      }
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        where.push(`(s.created_at, s.id) < ($${values.length - 1}::TIMESTAMPTZ, $${values.length}::UUID)`);
      }

      values.push(limit + 1);
      return many(
        `SELECT ${SPOOL_SELECT} ${SPOOL_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY s.created_at DESC, s.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * Move what is left, and refuse rather than clamp.
     *
     * The `WHERE` carries the bounds, so two prints finishing at once cannot both take
     * the last 40 grams: the second one matches no row and the use case hears about it.
     * The table's own CHECK would also catch it, but as a 500 rather than an answer.
     */
    async adjustRemaining({ spoolId, userId, grams }) {
      return one(
        `UPDATE public.filament_spools
            SET remaining_grams = remaining_grams - $3,
                finished_at = CASE
                  WHEN remaining_grams - $3 <= 0 THEN COALESCE(finished_at, now())
                  ELSE NULL
                END,
                updated_at = now()
          WHERE id = $1
            AND user_id = $2
            AND deleted_at IS NULL
            AND remaining_grams - $3 >= 0
            AND remaining_grams - $3 <= total_grams
          RETURNING id, remaining_grams, total_grams, finished_at`,
        [spoolId, userId, grams],
      );
    },

    async setFinished({ spoolId, userId, finished }) {
      return one(
        `UPDATE public.filament_spools
            SET finished_at = CASE WHEN $3::BOOLEAN THEN COALESCE(finished_at, now()) ELSE NULL END,
                updated_at = now()
          WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
          RETURNING id, finished_at`,
        [spoolId, userId, finished],
      );
    },

    async recordUsage({ spoolId, userId, grams, printLogId = null, note = '' }) {
      return one(
        `INSERT INTO public.filament_usage (spool_id, user_id, grams, print_log_id, note)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, spool_id, grams, print_log_id, note, created_at`,
        [spoolId, userId, grams, printLogId, note],
      );
    },

    async listUsage({ spoolId, userId, limit, cursor = null }) {
      const values = [spoolId, userId];
      const where = ['u.spool_id = $1', 'u.user_id = $2'];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        where.push(`(u.created_at, u.id) < ($${values.length - 1}::TIMESTAMPTZ, $${values.length}::UUID)`);
      }

      values.push(limit + 1);
      return many(
        `SELECT u.id, u.spool_id, u.grams, u.note, u.created_at,
                u.print_log_id, l.title AS print_log_title
           FROM public.filament_usage u
           LEFT JOIN public.print_logs l ON l.id = u.print_log_id AND l.deleted_at IS NULL
          WHERE ${where.join(' AND ')}
          ORDER BY u.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** The ledger's own total, for the one check worth running: does it match the row? */
    async totalUsed({ spoolId, userId }) {
      const row = await one(
        `SELECT COALESCE(SUM(grams), 0) AS used
           FROM public.filament_usage
          WHERE spool_id = $1 AND user_id = $2`,
        [spoolId, userId],
      );
      return Number(row?.used ?? 0);
    },
  };
}

export const spoolDb = makeSpoolDb();
