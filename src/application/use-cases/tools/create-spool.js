/**
 * Add a spool to the shelf.
 *
 * A new spool starts full unless the person says otherwise — most are added when they
 * are unwrapped, and asking "how much is in it" of a sealed spool is a silly question.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeFilamentSpool } from '../../../domain/entities/filament-spool.entity.js';
import { NotFoundError } from '../../errors/index.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeCreateSpool({ spoolRepository }) {
  return withDomainErrors(async function createSpool({ userId, ...input }) {
    const spool = makeFilamentSpool({ ...input, userId });

    const { id } = await spoolRepository.create({
      userId,
      materialId: spool.materialId,
      brand: spool.brand,
      colorName: spool.colorName,
      colorHex: spool.colorHex,
      diameterMm: spool.diameterMm,
      totalGrams: spool.totalGrams,
      remainingGrams: spool.remainingGrams,
      costCents: spool.costCents,
      currency: spool.currency,
      purchasedAt: spool.purchasedAt,
      openedAt: spool.openedAt,
      notes: spool.notes,
    });

    const row = await spoolRepository.findById(id, userId);
    if (!row) throw new NotFoundError('Spool');
    return toolsMapper.toApiSpool(row);
  });
}
