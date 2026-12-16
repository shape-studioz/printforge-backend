/**
 * Edit a request, while it is still taking offers.
 *
 * Once a maker has been accepted the terms are frozen: changing the quantity or the
 * budget under someone who has already agreed a price is how a marketplace earns a
 * reputation it cannot shed.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makePrintRequest } from '../../../domain/entities/print-request.entity.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeUpdatePrintRequest({ printRequestRepository }) {
  return withDomainErrors(async function updatePrintRequest({ requestId, user, fields }) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(row);
    if (!request.canBeEditedBy(user)) {
      throw new ForbiddenError('That is not your request.', 'NOT_REQUEST_OWNER');
    }
    if (!request.isOpenForOffers()) {
      throw new BadRequestError(
        'This job has a maker — the terms are settled.',
        'REQUEST_CLOSED',
      );
    }

    // Re-run the whole thing through the entity so an edit is held to the rules a
    // creation is: budget order, coordinate pairing, title length.
    //
    // The already-converted cents are dropped from the base whenever the patch names
    // the whole-unit field, or the entity would keep the old amount: it prefers the
    // cents it is handed over the figure it would have to convert.
    const base = { ...request };
    if ('budgetMin' in fields) delete base.budgetMinCents;
    if ('budgetMax' in fields) delete base.budgetMaxCents;

    const next = makePrintRequest({ ...base, ...fields, id: request.id });

    await printRequestRepository.update(requestId, {
      ...(fields.title !== undefined ? { title: next.title } : {}),
      ...(fields.notes !== undefined ? { notes: next.notes } : {}),
      ...(fields.quantity !== undefined ? { quantity: next.quantity } : {}),
      ...(fields.materialId !== undefined ? { materialId: next.materialId } : {}),
      ...(fields.filamentBrand !== undefined ? { filamentBrand: next.filamentBrand } : {}),
      ...(fields.colorName !== undefined ? { colorName: next.colorName } : {}),
      ...(fields.tech !== undefined ? { tech: next.tech } : {}),
      ...(fields.weightGrams !== undefined ? { weightGrams: next.weightGrams } : {}),
      ...(fields.estTimeHours !== undefined ? { estTimeHours: next.estTimeHours } : {}),
      ...(fields.deadline !== undefined ? { deadline: next.deadline } : {}),
      ...(fields.fulfillment !== undefined ? { fulfillment: next.fulfillment } : {}),
      ...(fields.budgetMin !== undefined ? { budgetMinCents: next.budgetMinCents } : {}),
      ...(fields.budgetMax !== undefined ? { budgetMaxCents: next.budgetMaxCents } : {}),
      ...(fields.currency !== undefined ? { currency: next.currency } : {}),
      ...(fields.city !== undefined ? { city: next.city } : {}),
      ...(fields.country !== undefined ? { country: next.country } : {}),
      ...(fields.lat !== undefined ? { lat: next.lat } : {}),
      ...(fields.lng !== undefined ? { lng: next.lng } : {}),
    });

    return printRequestMapper.toApiRequest(await printRequestRepository.findById(requestId), {
      viewerId: user.id,
    });
  });
}
