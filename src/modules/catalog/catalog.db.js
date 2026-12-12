/**
 * Catalog data access. SQL and row mapping, nothing else.
 *
 * Factory style, matching the Salesmate `data-access` layer: the query function is
 * injected, so a test can hand in a fake and a caller inside a transaction gets the
 * transaction's client without this file knowing about either.
 */
import { query, queryOne, queryMany } from '../../db/pool.js';

export function makeCatalogDb({ run = query, one = queryOne, many = queryMany } = {}) {
  return {
    /** Current version of each catalog — what the ETag and the cheap poll are built from. */
    async versions() {
      return many('SELECT catalog, version, row_count, updated_at FROM public.catalog_versions ORDER BY catalog');
    },

    async versionOf(catalog) {
      return one('SELECT catalog, version, row_count, updated_at FROM public.catalog_versions WHERE catalog = $1', [
        catalog,
      ]);
    },

    /**
     * Printer search.
     *
     * `search_index` is matched with LIKE against the normalised needle, which the
     * trigram GIN index serves. Ordering puts prefix hits first — typing "a1" should
     * surface the Bambu A1 before the Halot One, which also contains "a1" mid-string.
     * That is the ordering rule the app's local search already uses, so results do not
     * reshuffle when the client switches from its bundled CSV to the API.
     *
     * Paging is a keyset over the whole sort tuple `(rank, brand, model, id)`. The rank
     * expression is built first so its parameters keep stable positions and the cursor
     * comparison can reference the same expression.
     */
    async searchPrinters({ needle, brand, tech, limit, cursor }) {
      const values = [];
      const where = ['is_active = true'];

      let rank = '2';
      if (needle) {
        values.push(`${needle}%`, `% ${needle}%`);
        rank = '(CASE WHEN search_index LIKE $1 OR search_index LIKE $2 THEN 0 ELSE 1 END)';
        values.push(`%${needle}%`);
        where.push(`search_index LIKE $${values.length}`);
      }
      if (brand) {
        values.push(brand);
        where.push(`brand = $${values.length}`);
      }
      if (tech) {
        values.push(tech);
        where.push(`tech = $${values.length}`);
      }
      if (cursor) {
        values.push(cursor.rank, cursor.brand, cursor.model, cursor.id);
        const n = values.length;
        where.push(
          `(${rank}, brand, model, id) > ($${n - 3}::INTEGER, $${n - 2}::TEXT, $${n - 1}::TEXT, $${n}::TEXT)`,
        );
      }

      values.push(limit);
      const limitParam = `$${values.length}`;

      return many(
        `SELECT id, brand, model, tech, lifecycle, aliases, ${rank} AS rank
           FROM public.printer_models
          WHERE ${where.join(' AND ')}
          ORDER BY rank ASC, brand ASC, model ASC, id ASC
          LIMIT ${limitParam}`,
        values,
      );
    },

    async printerById(id) {
      return one(
        `SELECT id, brand, model, tech, lifecycle, aliases, is_active
           FROM public.printer_models
          WHERE id = $1`,
        [id],
      );
    },

    async printersByIds(ids) {
      if (!ids?.length) return [];
      return many(
        `SELECT id, brand, model, tech, lifecycle, aliases
           FROM public.printer_models
          WHERE id = ANY($1::TEXT[])`,
        [ids],
      );
    },

    async brands() {
      return many(
        `SELECT brand, COUNT(*)::INTEGER AS model_count
           FROM public.printer_models
          WHERE is_active = true
          GROUP BY brand
          ORDER BY brand ASC`,
      );
    },

    async materials({ technology } = {}) {
      const values = [];
      let filter = 'is_active = true';
      if (technology) {
        values.push(technology);
        filter += ` AND technology = $${values.length}`;
      }
      return many(
        `SELECT id, name, technology, category, is_abrasive, needs_enclosure, sort_order
           FROM public.materials
          WHERE ${filter}
          ORDER BY sort_order ASC, name ASC`,
        values,
      );
    },

    async materialsByIds(ids) {
      if (!ids?.length) return [];
      return many(
        `SELECT id, name, technology, category, is_abrasive, needs_enclosure, sort_order
           FROM public.materials
          WHERE id = ANY($1::TEXT[])`,
        [ids],
      );
    },

    async symptoms({ technology } = {}) {
      const values = [];
      let filter = 'is_active = true';
      if (technology) {
        values.push(technology);
        filter += ` AND technology = $${values.length}`;
      }
      return many(
        `SELECT id, group_name, label, technology, sort_order
           FROM public.symptoms
          WHERE ${filter}
          ORDER BY sort_order ASC, label ASC`,
        values,
      );
    },

    async symptomsByIds(ids) {
      if (!ids?.length) return [];
      return many(
        `SELECT id, group_name, label, technology, sort_order
           FROM public.symptoms
          WHERE id = ANY($1::TEXT[])`,
        [ids],
      );
    },

    /** Used by the writable admin endpoint in phase 11. */
    async upsertPrinter(printer) {
      return one(
        `INSERT INTO public.printer_models (id, brand, model, tech, lifecycle, aliases, search_index)
         VALUES ($1, $2, $3, $4, $5, $6::TEXT[], $7)
         ON CONFLICT (id) DO UPDATE SET
           brand = EXCLUDED.brand, model = EXCLUDED.model, tech = EXCLUDED.tech,
           lifecycle = EXCLUDED.lifecycle, aliases = EXCLUDED.aliases,
           search_index = EXCLUDED.search_index, is_active = true, updated_at = now()
         RETURNING id, brand, model, tech, lifecycle, aliases`,
        [printer.id, printer.brand, printer.model, printer.tech, printer.lifecycle, printer.aliases, printer.searchIndex],
      );
    },

    async bumpVersion(catalog) {
      return one(
        `UPDATE public.catalog_versions
            SET version = version + 1,
                row_count = (
                  CASE $1
                    WHEN 'printers'  THEN (SELECT COUNT(*) FROM public.printer_models WHERE is_active)
                    WHEN 'materials' THEN (SELECT COUNT(*) FROM public.materials WHERE is_active)
                    ELSE (SELECT COUNT(*) FROM public.symptoms WHERE is_active)
                  END
                ),
                updated_at = now()
          WHERE catalog = $1
          RETURNING catalog, version, row_count`,
        [catalog],
      );
    },

    _run: run,
  };
}

export const catalogDb = makeCatalogDb();
