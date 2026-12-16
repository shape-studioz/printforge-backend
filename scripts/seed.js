#!/usr/bin/env node
/**
 * Loads the three catalogs from `seeds/*.csv` into Postgres.
 *
 * Idempotent and safe to run on every deploy:
 *  - rows are upserted by their slug id, so ids referenced by existing posts never move
 *  - a row that disappears from the CSV is deactivated, not deleted — `posts.symptom_id`
 *    and `user_printers.printer_id` point at these, and a delete would either break a
 *    foreign key or silently orphan someone's profile
 *  - the catalog version is bumped only when something actually changed, so the app's
 *    `If-None-Match` keeps returning 304
 *
 * The CSVs here are copies of the app's bundled assets. They stay in the APK as the
 * offline fallback; this table is the source of truth.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool, closePool, withTransaction, query, queryOne } from '../src/adapters/service-providers/postgres/pool.js';
import { parseCsvRecords } from '../src/utilities/csv.js';
import { normaliseSearch } from '../src/domain/entities/catalog.entity.js';
import { createLogger } from '../src/infrastructure/logger/index.js';

const log = createLogger('seed');
const SEEDS_DIR = path.resolve(process.cwd(), 'seeds');

const TECH = (raw) => (String(raw).toLowerCase() === 'resin' ? 'RESIN' : 'FFF');
const BOOL = (raw) => raw === '1' || String(raw).toLowerCase() === 'true';
const INT = (raw, fallback) => {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
};

async function readSeed(file) {
  const text = await readFile(path.join(SEEDS_DIR, file), 'utf8');
  return parseCsvRecords(text);
}

async function seedPrinters() {
  const records = (await readSeed('printers.csv')).filter((r) => r.id);

  const rows = records.map((r) => {
    const aliases = String(r.aliases ?? '').split('|').map((a) => a.trim()).filter(Boolean);
    return {
      id: r.id,
      brand: r.brand,
      model: r.model,
      tech: TECH(r.tech),
      lifecycle: ['current', 'legacy', 'community'].includes(r.lifecycle) ? r.lifecycle : 'unknown',
      aliases,
      searchIndex: normaliseSearch([r.brand, r.model, ...aliases].join(' ')),
    };
  });

  // One statement for all 543 rows: arrays are unnested into a values list, which is
  // one round trip instead of 543 and one plan instead of 543.
  //
  // Aliases travel as pipe-joined text and are split in SQL: UNNEST cannot take a
  // ragged array-of-arrays, and the CSV already uses `|` as its alias separator.
  const result = await query(
    `INSERT INTO public.printer_models (id, brand, model, tech, lifecycle, aliases, search_index, is_active)
     SELECT id,
            brand,
            model,
            tech,
            lifecycle,
            CASE WHEN alias_blob = '' THEN '{}'::TEXT[] ELSE string_to_array(alias_blob, '|') END,
            search_index,
            true
       FROM UNNEST(
         $1::TEXT[], $2::TEXT[], $3::TEXT[], $4::TEXT[], $5::TEXT[], $6::TEXT[], $7::TEXT[]
       ) AS t(id, brand, model, tech, lifecycle, alias_blob, search_index)
     ON CONFLICT (id) DO UPDATE SET
       brand        = EXCLUDED.brand,
       model        = EXCLUDED.model,
       tech         = EXCLUDED.tech,
       lifecycle    = EXCLUDED.lifecycle,
       aliases      = EXCLUDED.aliases,
       search_index = EXCLUDED.search_index,
       is_active    = true,
       updated_at   = now()
     WHERE public.printer_models.brand        IS DISTINCT FROM EXCLUDED.brand
        OR public.printer_models.model        IS DISTINCT FROM EXCLUDED.model
        OR public.printer_models.tech         IS DISTINCT FROM EXCLUDED.tech
        OR public.printer_models.lifecycle    IS DISTINCT FROM EXCLUDED.lifecycle
        OR public.printer_models.aliases      IS DISTINCT FROM EXCLUDED.aliases
        OR public.printer_models.search_index IS DISTINCT FROM EXCLUDED.search_index
        OR public.printer_models.is_active    IS DISTINCT FROM true`,
    [
      rows.map((r) => r.id),
      rows.map((r) => r.brand),
      rows.map((r) => r.model),
      rows.map((r) => r.tech),
      rows.map((r) => r.lifecycle),
      rows.map((r) => r.aliases.join('|')),
      rows.map((r) => r.searchIndex),
    ],
  );

  const retired = await query(
    `UPDATE public.printer_models
        SET is_active = false, updated_at = now()
      WHERE is_active = true AND NOT (id = ANY($1::TEXT[]))`,
    [rows.map((r) => r.id)],
  );

  return { catalog: 'printers', total: rows.length, changed: result.rowCount, retired: retired.rowCount };
}

async function seedMaterials() {
  const records = (await readSeed('materials.csv')).filter((r) => r.id);
  const rows = records.map((r) => ({
    id: r.id,
    name: r.name,
    technology: TECH(r.technology),
    category: r.category || 'standard',
    isAbrasive: BOOL(r.is_abrasive),
    needsEnclosure: BOOL(r.needs_enclosure),
    sortOrder: INT(r.sort_order, 1000),
  }));

  const result = await query(
    `INSERT INTO public.materials (id, name, technology, category, is_abrasive, needs_enclosure, sort_order, is_active)
     SELECT *, true FROM UNNEST(
       $1::TEXT[], $2::TEXT[], $3::TEXT[], $4::TEXT[], $5::BOOLEAN[], $6::BOOLEAN[], $7::INTEGER[]
     ) AS t(id, name, technology, category, is_abrasive, needs_enclosure, sort_order)
     ON CONFLICT (id) DO UPDATE SET
       name            = EXCLUDED.name,
       technology      = EXCLUDED.technology,
       category        = EXCLUDED.category,
       is_abrasive     = EXCLUDED.is_abrasive,
       needs_enclosure = EXCLUDED.needs_enclosure,
       sort_order      = EXCLUDED.sort_order,
       is_active       = true,
       updated_at      = now()
     WHERE public.materials.name            IS DISTINCT FROM EXCLUDED.name
        OR public.materials.technology      IS DISTINCT FROM EXCLUDED.technology
        OR public.materials.category        IS DISTINCT FROM EXCLUDED.category
        OR public.materials.is_abrasive     IS DISTINCT FROM EXCLUDED.is_abrasive
        OR public.materials.needs_enclosure IS DISTINCT FROM EXCLUDED.needs_enclosure
        OR public.materials.sort_order      IS DISTINCT FROM EXCLUDED.sort_order
        OR public.materials.is_active       IS DISTINCT FROM true`,
    [
      rows.map((r) => r.id),
      rows.map((r) => r.name),
      rows.map((r) => r.technology),
      rows.map((r) => r.category),
      rows.map((r) => r.isAbrasive),
      rows.map((r) => r.needsEnclosure),
      rows.map((r) => r.sortOrder),
    ],
  );

  const retired = await query(
    `UPDATE public.materials SET is_active = false, updated_at = now()
      WHERE is_active = true AND NOT (id = ANY($1::TEXT[]))`,
    [rows.map((r) => r.id)],
  );

  return { catalog: 'materials', total: rows.length, changed: result.rowCount, retired: retired.rowCount };
}

async function seedSymptoms() {
  const records = (await readSeed('problem_taxonomy.csv')).filter((r) => r.id);
  const rows = records.map((r) => ({
    id: r.id,
    groupName: r.group,
    label: r.label,
    technology: TECH(r.tech),
    sortOrder: INT(r.sort_order, 1000),
  }));

  const result = await query(
    `INSERT INTO public.symptoms (id, group_name, label, technology, sort_order, is_active)
     SELECT *, true FROM UNNEST(
       $1::TEXT[], $2::TEXT[], $3::TEXT[], $4::TEXT[], $5::INTEGER[]
     ) AS t(id, group_name, label, technology, sort_order)
     ON CONFLICT (id) DO UPDATE SET
       group_name = EXCLUDED.group_name,
       label      = EXCLUDED.label,
       technology = EXCLUDED.technology,
       sort_order = EXCLUDED.sort_order,
       is_active  = true,
       updated_at = now()
     WHERE public.symptoms.group_name IS DISTINCT FROM EXCLUDED.group_name
        OR public.symptoms.label      IS DISTINCT FROM EXCLUDED.label
        OR public.symptoms.technology IS DISTINCT FROM EXCLUDED.technology
        OR public.symptoms.sort_order IS DISTINCT FROM EXCLUDED.sort_order
        OR public.symptoms.is_active  IS DISTINCT FROM true`,
    [
      rows.map((r) => r.id),
      rows.map((r) => r.groupName),
      rows.map((r) => r.label),
      rows.map((r) => r.technology),
      rows.map((r) => r.sortOrder),
    ],
  );

  const retired = await query(
    `UPDATE public.symptoms SET is_active = false, updated_at = now()
      WHERE is_active = true AND NOT (id = ANY($1::TEXT[]))`,
    [rows.map((r) => r.id)],
  );

  return { catalog: 'symptoms', total: rows.length, changed: result.rowCount, retired: retired.rowCount };
}

async function bumpVersion({ catalog, total, changed, retired }) {
  if (changed === 0 && retired === 0) {
    log.info({ catalog, total }, 'catalog unchanged');
    return;
  }
  const row = await queryOne(
    `UPDATE public.catalog_versions
        SET version = version + 1, row_count = $2, updated_at = now()
      WHERE catalog = $1
      RETURNING version`,
    [catalog, total],
  );
  log.info({ catalog, total, changed, retired, version: row?.version }, 'catalog seeded');
}

async function main() {
  await withTransaction(async () => {
    for (const seed of [seedPrinters, seedMaterials, seedSymptoms]) {
      const result = await seed();
      await bumpVersion(result);
    }
  });
}

main()
  .then(() => closePool())
  .then(() => process.exit(0))
  .catch(async (err) => {
    log.error({ err: { message: err.message, stack: err.stack } }, 'seed failed');
    await closePool().catch(() => {});
    process.exit(1);
  });

export { pool };
