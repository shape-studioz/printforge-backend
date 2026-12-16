/**
 * Edit a spool's details.
 *
 * `remainingGrams` is deliberately not editable here: it moves only through a usage
 * row, so the shelf and the ledger cannot drift apart. Correcting it is `POST /usage`
 * with a negative amount — which keeps the correction visible in the history.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeFilamentSpool } from '../../../domain/entities/filament-spool.entity.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeUpdateSpool({ spoolRepository }) {
  return withDomainErrors(async function updateSpool({ spoolId, userId, fields }) {
    const existing = await spoolRepository.findById(spoolId, userId);
    if (!existing) throw new NotFoundError('Spool');

    const next = { ...fields };

    // Validate the whole spool as it would be after the edit — a new `totalGrams` below
    // what is already left is the edit this catches.
    const merged = makeFilamentSpool({
      userId,
      materialId: next.materialId ?? existing.material_id,
      brand: next.brand ?? existing.brand,
      colorName: next.colorName ?? existing.color_name,
      colorHex: next.colorHex ?? existing.color_hex,
      diameterMm: next.diameterMm ?? existing.diameter_mm,
      totalGrams: next.totalGrams ?? existing.total_grams,
      remainingGrams: existing.remaining_grams,
      cost: 'cost' in next ? next.cost : undefined,
      costCents: 'cost' in next ? undefined : existing.cost_cents,
      currency: next.currency ?? existing.currency,
      purchasedAt: next.purchasedAt ?? existing.purchased_at,
      openedAt: next.openedAt ?? existing.opened_at,
      notes: next.notes ?? existing.notes,
    });

    const patch = {};
    for (const key of ['materialId', 'brand', 'colorName', 'colorHex', 'diameterMm', 'totalGrams', 'currency', 'purchasedAt', 'openedAt', 'notes']) {
      if (key in fields) patch[key] = merged[key];
    }
    if ('cost' in fields) patch.costCents = merged.costCents;

    if (!Object.keys(patch).length) throw new BadRequestError('Nothing to change.', 'EMPTY_PATCH');

    await spoolRepository.update(spoolId, userId, patch);
    return toolsMapper.toApiSpool(await spoolRepository.findById(spoolId, userId));
  });
}
