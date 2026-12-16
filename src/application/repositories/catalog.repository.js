/** Printers, materials and symptoms. Read-mostly; writes arrive with the admin phase. */
import { definePort } from './define-port.js';

export const CatalogRepositoryPort = definePort('CatalogRepository', [
  'getVersions',
  'getVersion',
  'searchPrinters',
  'findPrinterById',
  'findPrintersByIds',
  'listBrands',
  'listMaterials',
  'findMaterialsByIds',
  'listSymptoms',
  'findSymptomsByIds',
  'upsertPrinter',
  'bumpVersion',
]);
