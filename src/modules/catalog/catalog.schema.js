/**
 * Request shapes for the catalog endpoints, and the serialisers that decide what a
 * catalog row looks like on the wire.
 *
 * The field names match the Android models exactly (`PrinterModel`, `Material`,
 * `Symptom` in `data/model/Catalog.kt`), so the client's parser is a direct mapping and
 * the bundled CSV fallback and the API produce the same objects.
 */
import { z } from 'zod';

export const technologyEnum = z.enum(['FFF', 'RESIN']);

export const listPrintersQuery = z.object({
  q: z.string().trim().max(120).optional(),
  brand: z.string().trim().max(80).optional(),
  tech: technologyEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

export const listMaterialsQuery = z.object({
  tech: technologyEnum.optional(),
});

export const listSymptomsQuery = z.object({
  tech: technologyEnum.optional(),
  grouped: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export const printerIdParam = z.object({
  id: z.string().trim().min(1).max(120),
});

export function serialisePrinter(row) {
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    displayName: `${row.brand} ${row.model}`,
    tech: row.tech,
    lifecycle: row.lifecycle,
    aliases: row.aliases ?? [],
  };
}

export function serialiseMaterial(row) {
  return {
    id: row.id,
    name: row.name,
    technology: row.technology,
    category: row.category,
    isAbrasive: row.is_abrasive,
    needsEnclosure: row.needs_enclosure,
    sortOrder: row.sort_order,
  };
}

export function serialiseSymptom(row) {
  return {
    id: row.id,
    group: row.group_name,
    label: row.label,
    technology: row.technology,
    sortOrder: row.sort_order,
  };
}
