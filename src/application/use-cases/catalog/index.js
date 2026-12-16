/** The catalog group's composition root. */
import { makeGetCatalogVersions } from './get-catalog-versions.js';
import { makeGetCatalogEtag } from './get-catalog-etag.js';
import { makeSearchPrinters } from './search-printers.js';
import { makeGetPrinter } from './get-printer.js';
import { makeListBrands } from './list-brands.js';
import { makeListCatalogMaterials } from './list-catalog-materials.js';
import { makeListSymptoms } from './list-symptoms.js';

export function makeCatalogUseCases({ catalogRepository }) {
  return {
    getCatalogVersions: makeGetCatalogVersions({ catalogRepository }),
    getCatalogEtag: makeGetCatalogEtag({ catalogRepository }),
    searchPrinters: makeSearchPrinters({ catalogRepository }),
    getPrinter: makeGetPrinter({ catalogRepository }),
    listBrands: makeListBrands({ catalogRepository }),
    listCatalogMaterials: makeListCatalogMaterials({ catalogRepository }),
    listSymptoms: makeListSymptoms({ catalogRepository }),
  };
}
