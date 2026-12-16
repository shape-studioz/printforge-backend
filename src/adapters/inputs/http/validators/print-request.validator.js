/**
 * Request shapes for `/v1/print-requests`.
 *
 * Money arrives in whole units — `12.50`, what a person types — and is turned into
 * integer cents by the domain. The API never takes or returns a bare minor-unit number,
 * because `1250` gets rendered as $1,250 exactly once, in front of someone's customer.
 */
import { z } from 'zod';
import {
  REQUEST_STATUSES,
  REQUEST_SORTS,
  FULFILLMENTS,
  MAX_RADIUS_KM,
} from '../../../../domain/constants/print-request.js';
import { TECHNOLOGIES } from '../../../../domain/constants/technology.js';

const catalogId = z.string().trim().min(1).max(120);
const cursor = z.string().trim().min(1).max(512).optional();
const limit = z.coerce.number().int().min(1).max(50).default(20);
const money = z.coerce.number().min(0).max(1_000_000);
const currency = z.string().trim().length(3).regex(/^[A-Za-z]{3}$/);

const locationFields = {
  city: z.string().trim().max(120).nullish(),
  country: z.string().trim().max(120).nullish(),
  lat: z.coerce.number().min(-90).max(90).nullish(),
  lng: z.coerce.number().min(-180).max(180).nullish(),
};

export const createRequestBody = z.object({
  title: z.string().trim().min(5).max(200),
  notes: z.string().trim().max(8000).default(''),
  quantity: z.coerce.number().int().min(1).max(10_000).default(1),
  materialId: catalogId.nullish(),
  filamentBrand: z.string().trim().max(120).nullish(),
  colorName: z.string().trim().max(60).nullish(),
  tech: z.enum(TECHNOLOGIES).nullish(),
  weightGrams: z.coerce.number().min(0).max(1_000_000).nullish(),
  estTimeHours: z.coerce.number().min(0).max(10_000).nullish(),
  deadline: z.iso.date().nullish(),
  fulfillment: z.enum(FULFILLMENTS).default('either'),
  budgetMin: money.nullish(),
  budgetMax: money.nullish(),
  currency: currency.default('USD'),
  ...locationFields,
  mediaIds: z.array(z.uuid()).max(10).default([]),
});

export const updateRequestBody = z
  .object({
    title: z.string().trim().min(5).max(200).optional(),
    notes: z.string().trim().max(8000).optional(),
    quantity: z.coerce.number().int().min(1).max(10_000).optional(),
    materialId: catalogId.nullish(),
    filamentBrand: z.string().trim().max(120).nullish(),
    colorName: z.string().trim().max(60).nullish(),
    tech: z.enum(TECHNOLOGIES).nullish(),
    weightGrams: z.coerce.number().min(0).max(1_000_000).nullish(),
    estTimeHours: z.coerce.number().min(0).max(10_000).nullish(),
    deadline: z.iso.date().nullish(),
    fulfillment: z.enum(FULFILLMENTS).optional(),
    budgetMin: money.nullish(),
    budgetMax: money.nullish(),
    currency: currency.optional(),
    ...locationFields,
  })
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

export const listRequestsQuery = z
  .object({
    status: z.enum(REQUEST_STATUSES).optional(),
    materialId: catalogId.optional(),
    tech: z.enum(TECHNOLOGIES).optional(),
    fulfillment: z.enum(FULFILLMENTS).optional(),
    city: z.string().trim().max(120).optional(),
    q: z.string().trim().min(1).max(200).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(1).max(MAX_RADIUS_KM).optional(),
    sort: z.enum(REQUEST_SORTS).default('recent'),
    limit,
    cursor,
  })
  // Half a position silently places everything on the equator, so it is refused here
  // as well as in the domain.
  .refine(
    (q) => (q.lat === undefined) === (q.lng === undefined),
    'Send both lat and lng, or neither.',
  )
  .refine(
    (q) => q.sort !== 'nearest' || q.lat !== undefined,
    'Sorting by distance needs a position.',
  );

export const myRequestsQuery = z.object({
  role: z.enum(['requester', 'maker']).default('requester'),
  status: z.enum(REQUEST_STATUSES).optional(),
  limit,
  cursor,
});

export const statusBody = z.object({ status: z.enum(REQUEST_STATUSES) });

export const createOfferBody = z.object({
  price: money,
  currency: currency.optional(),
  etaDays: z.coerce.number().int().min(0).max(365).nullish(),
  message: z.string().trim().max(4000).default(''),
});

export const offerActionBody = z.object({ action: z.enum(['decline', 'withdraw']) });

export const pageQuery = z.object({ limit, cursor });
export const requestIdParam = z.object({ requestId: z.uuid() });
export const offerIdParam = z.object({ offerId: z.uuid() });
