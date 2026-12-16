/** Print logs, as SQL. */
import { queryOne, queryMany } from '../pool.js';

const LOG_SELECT = `
  l.id, l.user_id, l.printer_row_id, l.material_id, l.spool_id, l.post_id, l.print_request_id,
  l.title, l.notes, l.result, l.failure_reason, l.duration_minutes, l.weight_grams,
  l.layer_height_mm, l.nozzle_mm, l.material_cost_cents, l.electricity_cost_cents,
  l.other_cost_cents, l.currency, l.printed_at, l.created_at, l.updated_at,
  pm.brand AS printer_brand, pm.model AS printer_model,
  m.name AS material_name,
  s.brand AS spool_brand, s.color_name AS spool_color_name, s.color_hex AS spool_color_hex
`;

const LOG_JOINS = `
  FROM public.print_logs l
  LEFT JOIN public.user_printers up ON up.id = l.printer_row_id
  LEFT JOIN public.printer_models pm ON pm.id = up.printer_id
  LEFT JOIN public.materials m ON m.id = l.material_id
  LEFT JOIN public.filament_spools s ON s.id = l.spool_id
`;

export function makePrintLogDb({ one = queryOne, many = queryMany } = {}) {
  return {
    async create(log) {
      const row = await one(
        `INSERT INTO public.print_logs
           (user_id, printer_row_id, material_id, spool_id, post_id, print_request_id, title,
            notes, result, failure_reason, duration_minutes, weight_grams, layer_height_mm,
            nozzle_mm, material_cost_cents, electricity_cost_cents, other_cost_cents, currency,
            printed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
                 COALESCE($19::TIMESTAMPTZ, now()))
         RETURNING id`,
        [
          log.userId,
          log.printerRowId,
          log.materialId,
          log.spoolId,
          log.postId,
          log.printRequestId,
          log.title,
          log.notes,
          log.result,
          log.failureReason,
          log.durationMinutes,
          log.weightGrams,
          log.layerHeightMm,
          log.nozzleMm,
          log.materialCostCents,
          log.electricityCostCents,
          log.otherCostCents,
          log.currency,
          log.printedAt,
        ],
      );
      return row;
    },

    async findById(id, userId) {
      return one(
        `SELECT ${LOG_SELECT} ${LOG_JOINS}
          WHERE l.id = $1 AND l.user_id = $2 AND l.deleted_at IS NULL`,
        [id, userId],
      );
    },

    async update(id, userId, fields) {
      const columns = {
        printerRowId: 'printer_row_id',
        materialId: 'material_id',
        spoolId: 'spool_id',
        postId: 'post_id',
        printRequestId: 'print_request_id',
        title: 'title',
        notes: 'notes',
        result: 'result',
        failureReason: 'failure_reason',
        durationMinutes: 'duration_minutes',
        weightGrams: 'weight_grams',
        layerHeightMm: 'layer_height_mm',
        nozzleMm: 'nozzle_mm',
        materialCostCents: 'material_cost_cents',
        electricityCostCents: 'electricity_cost_cents',
        otherCostCents: 'other_cost_cents',
        currency: 'currency',
        printedAt: 'printed_at',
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
        `UPDATE public.print_logs SET ${sets.join(', ')}
          WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        values,
      );
    },

    async softDelete(id, userId) {
      return one(
        `UPDATE public.print_logs SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        [id, userId],
      );
    },

    /** Newest first, keyset on `(printed_at, id)` — the index this table was built for. */
    async list({ userId, result = null, printerRowId = null, spoolId = null, limit, cursor = null }) {
      const values = [userId];
      const where = ['l.user_id = $1', 'l.deleted_at IS NULL'];

      if (result) {
        values.push(result);
        where.push(`l.result = $${values.length}`);
      }
      if (printerRowId) {
        values.push(printerRowId);
        where.push(`l.printer_row_id = $${values.length}`);
      }
      if (spoolId) {
        values.push(spoolId);
        where.push(`l.spool_id = $${values.length}`);
      }
      if (cursor) {
        values.push(cursor.printedAt, cursor.id);
        where.push(`(l.printed_at, l.id) < ($${values.length - 1}::TIMESTAMPTZ, $${values.length}::UUID)`);
      }

      values.push(limit + 1);
      return many(
        `SELECT ${LOG_SELECT} ${LOG_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY l.printed_at DESC, l.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * The numbers on the dashboard: totals, failures, hours and money over a window.
     *
     * Done in one statement because every one of them is a `SUM` over the same rows, and
     * seven round trips to render one card is how a simple screen gets slow.
     */
    async summary({ userId, since = null }) {
      const values = [userId, since];
      return one(
        `SELECT
            COUNT(*)::BIGINT                                              AS total,
            COUNT(*) FILTER (WHERE result = 'success')::BIGINT            AS successes,
            COUNT(*) FILTER (WHERE result IN ('partial', 'failed'))::BIGINT AS failures,
            COUNT(*) FILTER (WHERE result = 'cancelled')::BIGINT          AS cancelled,
            COALESCE(SUM(duration_minutes), 0)::BIGINT                    AS total_minutes,
            COALESCE(SUM(weight_grams), 0)                                AS total_grams,
            COALESCE(SUM(material_cost_cents + electricity_cost_cents + other_cost_cents), 0)::BIGINT
                                                                          AS total_cost_cents,
            COALESCE(SUM(material_cost_cents), 0)::BIGINT                 AS material_cost_cents,
            COALESCE(SUM(electricity_cost_cents), 0)::BIGINT              AS electricity_cost_cents,
            COALESCE(SUM(other_cost_cents), 0)::BIGINT                    AS other_cost_cents,
            MIN(currency)                                                 AS currency
           FROM public.print_logs
          WHERE user_id = $1
            AND deleted_at IS NULL
            AND ($2::TIMESTAMPTZ IS NULL OR printed_at >= $2)`,
        values,
      );
    },

    /** Per-machine totals, so "which printer keeps failing" has an answer. */
    async byPrinter({ userId, since = null }) {
      return many(
        `SELECT
            l.printer_row_id,
            pm.brand AS printer_brand,
            pm.model AS printer_model,
            up.display_name AS printer_display_name,
            COUNT(*)::BIGINT AS total,
            COUNT(*) FILTER (WHERE l.result IN ('partial', 'failed'))::BIGINT AS failures,
            COALESCE(SUM(l.duration_minutes), 0)::BIGINT AS total_minutes
           FROM public.print_logs l
           LEFT JOIN public.user_printers up ON up.id = l.printer_row_id
           LEFT JOIN public.printer_models pm ON pm.id = up.printer_id
          WHERE l.user_id = $1
            AND l.deleted_at IS NULL
            AND ($2::TIMESTAMPTZ IS NULL OR l.printed_at >= $2)
          GROUP BY l.printer_row_id, pm.brand, pm.model, up.display_name
          ORDER BY total DESC`,
        [userId, since],
      );
    },
  };
}

export const printLogDb = makePrintLogDb();
