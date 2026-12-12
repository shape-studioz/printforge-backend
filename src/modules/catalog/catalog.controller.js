/**
 * HTTP in, HTTP out. No rules here.
 *
 * The list endpoints answer `304 Not Modified` when the client's `If-None-Match`
 * matches the catalog's current version. 543 printers is ~60 KB; on a phone opening the
 * printer picker, not sending it is the difference between instant and a spinner.
 */
import { catalogService } from './catalog.service.js';
import { ok, page } from '../../shared/http/index.js';
import { decodeCursor } from '../../shared/http/cursor.js';
import { q } from '../../middleware/validate.js';

const CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=86400';

async function withCatalogCache(catalog, req, res) {
  const etag = await catalogService.etagFor(catalog);
  if (!etag) return false;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', CACHE_CONTROL);
  if (req.get('if-none-match') === etag) {
    res.status(304).end();
    return true;
  }
  return false;
}

export const catalogController = {
  async versions(req, res) {
    const data = await catalogService.versions();
    res.setHeader('Cache-Control', 'public, max-age=60');
    return ok(res, data);
  },

  async listPrinters(req, res) {
    const { q: search, brand, tech, limit, cursor } = q(req);

    // Only an unfiltered listing is cacheable by version; a search result is not, and
    // handing it the same ETag would serve one query's results for another's.
    const cacheable = !search && !brand && !tech && !cursor;
    if (cacheable && (await withCatalogCache('printers', req, res))) return undefined;

    const { items, nextCursor } = await catalogService.listPrinters({
      q: search,
      brand,
      tech,
      limit,
      cursor: decodeCursor(cursor),
    });
    return page(res, items, { nextCursor });
  },

  async getPrinter(req, res) {
    return ok(res, await catalogService.getPrinter(req.params.id));
  },

  async listBrands(req, res) {
    if (await withCatalogCache('printers', req, res)) return undefined;
    return ok(res, await catalogService.listBrands());
  },

  async listMaterials(req, res) {
    const { tech } = q(req);
    if (!tech && (await withCatalogCache('materials', req, res))) return undefined;
    return ok(res, await catalogService.listMaterials({ tech }));
  },

  async listSymptoms(req, res) {
    const { tech, grouped } = q(req);
    if (!tech && grouped && (await withCatalogCache('symptoms', req, res))) return undefined;
    return ok(res, await catalogService.listSymptoms({ tech, grouped }));
  },
};
