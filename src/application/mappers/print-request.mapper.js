/**
 * Print request rows → the domain, and → the API.
 *
 * Money leaves as `{ amount, currency }` — a number in whole units next to the code it
 * is in. A bare `1250` on the wire is the kind of field that gets rendered as $1,250
 * exactly once, in front of someone's customer.
 *
 * The offers on a request are visible to the requester and to the maker who wrote them,
 * and to nobody else. That is enforced here, in `toApiRequest`, because it is a shape
 * decision: a payload that never carries the list cannot leak it.
 */
import { makePrintRequest } from '../../domain/entities/print-request.entity.js';
import { makePrintOffer } from '../../domain/entities/print-offer.entity.js';
import { toApiMoney } from '../../domain/value-objects/money.js';

export function toDomainRequest(row) {
  if (!row) return null;
  return makePrintRequest({
    id: row.id,
    requesterId: row.requester_id,
    title: row.title,
    notes: row.notes ?? '',
    status: row.status,
    quantity: row.quantity,
    materialId: row.material_id ?? null,
    filamentBrand: row.filament_brand ?? null,
    colorName: row.color_name ?? null,
    tech: row.tech ?? null,
    weightGrams: row.weight_grams,
    estTimeHours: row.est_time_hours,
    deadline: row.deadline ?? null,
    fulfillment: row.fulfillment,
    budgetMinCents: row.budget_min_cents ?? null,
    budgetMaxCents: row.budget_max_cents ?? null,
    currency: row.currency,
    city: row.city ?? null,
    country: row.country ?? null,
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    offerCount: row.offer_count ?? 0,
    acceptedOfferId: row.accepted_offer_id ?? null,
    acceptedMakerId: row.accepted_maker_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? null,
    cancelledAt: row.cancelled_at ?? null,
    deletedAt: row.deleted_at ?? null,
  });
}

export function toDomainOffer(row) {
  if (!row) return null;
  return makePrintOffer({
    id: row.id,
    requestId: row.request_id,
    makerId: row.maker_id,
    priceCents: row.price_cents,
    currency: row.currency,
    etaDays: row.eta_days ?? null,
    message: row.message ?? '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function requesterCard(row) {
  return {
    id: row.requester_id,
    displayName: row.requester_display_name,
    username: row.requester_username,
    photoUrl: row.requester_photo_url ?? null,
  };
}

export function toApiOffer(row, { viewerId = null } = {}) {
  if (!row) return null;
  const offer = toDomainOffer(row);
  return {
    id: offer.id,
    requestId: offer.requestId,
    maker: {
      id: offer.makerId,
      displayName: row.maker_display_name,
      username: row.maker_username,
      photoUrl: row.maker_photo_url ?? null,
      stats: { prints: row.maker_prints ?? 0, followers: row.maker_followers ?? 0 },
    },
    price: toApiMoney(offer.priceCents, offer.currency),
    etaDays: offer.etaDays,
    message: offer.message,
    status: offer.status,
    createdAt: offer.createdAt,
    viewer: { isMine: Boolean(viewerId) && offer.makerId === viewerId },
    ...(row.request_title ? { request: { id: offer.requestId, title: row.request_title, status: row.request_status } } : {}),
  };
}

/** A card on the board — no notes, no coordinates, no offers. */
export function toApiRequestCard(row, { viewerId = null } = {}) {
  if (!row) return null;
  const request = toDomainRequest(row);
  return {
    id: request.id,
    title: request.title,
    status: request.status,
    quantity: request.quantity,
    material: request.materialId ? { id: request.materialId, name: row.material_name ?? null } : null,
    tech: request.tech,
    deadline: request.deadline,
    fulfillment: request.fulfillment,
    budget: {
      min: toApiMoney(request.budgetMinCents, request.currency),
      max: toApiMoney(request.budgetMaxCents, request.currency),
    },
    // The city, never the coordinates: a board that hands out a stranger's exact
    // position is a different product with different consequences.
    location: { city: request.city, country: request.country },
    distanceKm: row.distance_km === undefined || row.distance_km === null ? null : Math.round(Number(row.distance_km) * 10) / 10,
    requester: requesterCard(row),
    counts: { offers: request.offerCount },
    createdAt: request.createdAt,
    viewer: {
      isMine: request.isRequester(viewerId),
      isAcceptedMaker: request.isAcceptedMaker(viewerId),
    },
  };
}

export function toApiRequest(row, { viewerId = null, offers = null, myOffer = null } = {}) {
  if (!row) return null;
  const request = toDomainRequest(row);
  const isRequester = request.isRequester(viewerId);

  return {
    ...toApiRequestCard(row, { viewerId }),
    notes: request.notes,
    filamentBrand: request.filamentBrand,
    colorName: request.colorName,
    weightGrams: request.weightGrams,
    estTimeHours: request.estTimeHours,
    acceptedOfferId: request.acceptedOfferId,
    acceptedMakerId: request.acceptedMakerId,
    completedAt: request.completedAt,
    cancelledAt: request.cancelledAt,
    // The requester sees every offer. A maker sees only their own: the others' prices
    // are not theirs to read, and a visible low bid is one someone undercuts.
    offers: isRequester && offers ? offers.map((o) => toApiOffer(o, { viewerId })) : null,
    myOffer: !isRequester && myOffer ? toApiOffer(myOffer, { viewerId }) : null,
    viewer: {
      isMine: isRequester,
      isAcceptedMaker: request.isAcceptedMaker(viewerId),
      canOffer: !isRequester && request.isOpenForOffers() && !myOffer,
      canEdit: isRequester && request.isOpenForOffers(),
    },
  };
}
