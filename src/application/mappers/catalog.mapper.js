/**
 * Catalog rows → the wire.
 *
 * The field names match the Android models exactly (`PrinterModel`, `Material`,
 * `Symptom` in `data/model/Catalog.kt`), so the client's parser is a direct mapping and
 * its bundled CSV fallback and this API produce the same objects.
 */
import { makePrinterModel, makeMaterial, makeSymptom } from '../../domain/entities/catalog.entity.js';

export function toDomainPrinter(row) {
  return makePrinterModel({
    id: row.id,
    brand: row.brand,
    model: row.model,
    technology: row.tech,
    lifecycle: row.lifecycle,
    aliases: row.aliases ?? [],
    isActive: row.is_active ?? true,
  });
}

export function toDomainMaterial(row) {
  return makeMaterial({
    id: row.id,
    name: row.name,
    technology: row.technology,
    category: row.category,
    isAbrasive: row.is_abrasive,
    needsEnclosure: row.needs_enclosure,
    sortOrder: row.sort_order,
  });
}

export function toDomainSymptom(row) {
  return makeSymptom({
    id: row.id,
    group: row.group_name,
    label: row.label,
    technology: row.technology,
    sortOrder: row.sort_order,
  });
}

export function toApiPrinter(row) {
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

export function toApiMaterial(row) {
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

export function toApiSymptom(row) {
  return {
    id: row.id,
    group: row.group_name,
    label: row.label,
    technology: row.technology,
    sortOrder: row.sort_order,
  };
}

export function toApiBrand(row) {
  return { brand: row.brand, modelCount: row.model_count };
}

export function toApiVersions(rows) {
  const data = {};
  for (const row of rows) {
    data[row.catalog] = { version: row.version, rowCount: row.row_count, updatedAt: row.updated_at };
  }
  return data;
}
