/**
 * Catalog rules: normalising a search the same way the client does, grouping the
 * taxonomy, and turning the stored catalog version into a cache validator.
 */
import { catalogDb } from './catalog.db.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { buildPage } from '../../shared/http/index.js';
import { normaliseSearch } from '../../shared/util/csv.js';
import { serialisePrinter, serialiseMaterial, serialiseSymptom } from './catalog.schema.js';

export function makeCatalogService({ db = catalogDb } = {}) {
  return {
    async versions() {
      const rows = await db.versions();
      const data = {};
      for (const row of rows) {
        data[row.catalog] = { version: row.version, rowCount: row.row_count, updatedAt: row.updated_at };
      }
      return data;
    },

    /** The ETag for a catalog list: its version, so a changed catalog invalidates in one bump. */
    async etagFor(catalog) {
      const row = await db.versionOf(catalog);
      return row ? `W/"${catalog}-${row.version}"` : null;
    },

    async listPrinters({ q, brand, tech, limit, cursor }) {
      // The needle is normalised exactly as the stored index was, so "Ender-3 V3",
      // "ender 3 v3" and "ENDER3 V3" all reach the same rows.
      const needle = q ? normaliseSearch(q) : null;

      const rows = await db.searchPrinters({
        needle: needle || null,
        brand: brand || null,
        tech: tech || null,
        limit: limit + 1,
        cursor,
      });

      const { items, nextCursor } = buildPage(rows, limit, (row) => ({
        rank: row.rank,
        brand: row.brand,
        model: row.model,
        id: row.id,
      }));

      return { items: items.map(serialisePrinter), nextCursor };
    },

    async getPrinter(id) {
      const row = await db.printerById(id);
      if (!row || !row.is_active) throw new NotFoundError('Printer');
      return serialisePrinter(row);
    },

    async listBrands() {
      const rows = await db.brands();
      return rows.map((row) => ({ brand: row.brand, modelCount: row.model_count }));
    },

    async listMaterials({ tech }) {
      const rows = await db.materials({ technology: tech || null });
      return rows.map(serialiseMaterial);
    },

    /**
     * Explore renders the taxonomy as groups of symptoms, so the grouping is done here
     * rather than in the client: the order of groups is the order of their first
     * symptom's `sort_order`, which is how the curated CSV encodes priority.
     */
    async listSymptoms({ tech, grouped }) {
      const rows = await db.symptoms({ technology: tech || null });
      const symptoms = rows.map(serialiseSymptom);
      if (!grouped) return symptoms;

      const groups = new Map();
      for (const symptom of symptoms) {
        if (!groups.has(symptom.group)) groups.set(symptom.group, []);
        groups.get(symptom.group).push(symptom);
      }
      return [...groups.entries()].map(([name, items]) => ({ name, symptoms: items }));
    },
  };
}

export const catalogService = makeCatalogService();
