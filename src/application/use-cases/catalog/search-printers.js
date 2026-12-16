/**
 * Find a printer.
 *
 * The needle is normalised exactly as the stored index was — `normaliseSearch` is in
 * the domain precisely so this and the app's bundled-CSV search cannot drift — so
 * "Ender-3 V3", "ender 3 v3" and "ENDER3 V3" all reach the same rows.
 *
 * Paging is a keyset over the whole sort tuple, not an offset: someone adding a printer
 * to the catalog mid-scroll must not make page two repeat a row from page one.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { normaliseSearch } from '../../../domain/entities/catalog.entity.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeSearchPrinters({ catalogRepository }) {
  return withDomainErrors(async function searchPrinters({ q, brand, tech, limit, cursor }) {
    const needle = q ? normaliseSearch(q) : null;

    const rows = await catalogRepository.searchPrinters({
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

    return { items: items.map(catalogMapper.toApiPrinter), nextCursor };
  });
}
