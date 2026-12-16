/**
 * `/v1/catalog` controllers.
 *
 * The list endpoints answer `304 Not Modified` when the client's `If-None-Match`
 * matches the catalog's current version. 543 printers is ~60 KB; on a phone opening the
 * printer picker, not sending it is the difference between instant and a spinner.
 *
 * Only an *unfiltered* listing is cacheable by version. A search result is not, and
 * handing it the same ETag would serve one query's results for another's — which is
 * exactly the kind of bug that only shows up for the second user.
 */
import { ok, page, notModified } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';
import { Catalog } from '../../../../../domain/constants/catalog.js';

const CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=86400';

export function makeCatalogControllers({ useCases }) {
  /**
   * @returns {{hit: true, response: object} | {hit: false, headers: object}}
   *   `hit` means the client already has this version and gets a 304.
   */
  async function catalogCache(catalog, httpRequest) {
    const etag = await useCases.getCatalogEtag({ catalog });
    if (!etag) return { hit: false, headers: {} };

    const headers = { ETag: etag, 'Cache-Control': CACHE_CONTROL };
    if (httpRequest.headers['if-none-match'] === etag) return { hit: true, response: notModified({ headers }) };
    return { hit: false, headers };
  }

  return {
    versions: async () =>
      ok(await useCases.getCatalogVersions(), { headers: { 'Cache-Control': 'public, max-age=60' } }),

    listPrinters: async (httpRequest) => {
      const { q, brand, tech, limit, cursor } = httpRequest.query;

      const cacheable = !q && !brand && !tech && !cursor;
      let headers;
      if (cacheable) {
        const cache = await catalogCache(Catalog.PRINTERS, httpRequest);
        if (cache.hit) return cache.response;
        headers = cache.headers;
      }

      const result = await useCases.searchPrinters({ q, brand, tech, limit, cursor: decodeCursor(cursor) });
      return page(result.items, { nextCursor: result.nextCursor, headers });
    },

    getPrinter: async (httpRequest) => ok(await useCases.getPrinter({ id: httpRequest.params.id })),

    listBrands: async (httpRequest) => {
      const cache = await catalogCache(Catalog.PRINTERS, httpRequest);
      if (cache.hit) return cache.response;
      return ok(await useCases.listBrands(), { headers: cache.headers });
    },

    listMaterials: async (httpRequest) => {
      const { tech } = httpRequest.query;
      let headers;
      if (!tech) {
        const cache = await catalogCache(Catalog.MATERIALS, httpRequest);
        if (cache.hit) return cache.response;
        headers = cache.headers;
      }
      return ok(await useCases.listCatalogMaterials({ tech }), { headers });
    },

    listSymptoms: async (httpRequest) => {
      const { tech, grouped } = httpRequest.query;
      let headers;
      if (!tech && grouped) {
        const cache = await catalogCache(Catalog.SYMPTOMS, httpRequest);
        if (cache.hit) return cache.response;
        headers = cache.headers;
      }
      return ok(await useCases.listSymptoms({ tech, grouped }), { headers });
    },
  };
}
