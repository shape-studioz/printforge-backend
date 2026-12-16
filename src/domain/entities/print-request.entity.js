/**
 * A request to have something printed.
 *
 * The status ladder lives here as data (`REQUEST_TRANSITIONS`) rather than as a chain
 * of `if`s in a use case. The app walks the same ladder; encoding it once means the two
 * cannot drift into disagreeing about what comes next, which on a marketplace means a
 * maker and a requester seeing different buttons on the same job.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { UserRole } from '../constants/user.js';
import {
  RequestStatus,
  REQUEST_TRANSITIONS,
  OPEN_STATUSES,
  Fulfillment,
} from '../constants/print-request.js';
import { toCents, makeCurrency } from '../value-objects/money.js';

const MIN_TITLE = 5;
const MAX_TITLE = 200;
const MAX_NOTES = 8_000;

export function makePrintRequest({
  id = null,
  requesterId,
  title,
  notes = '',
  status = RequestStatus.OPEN,
  quantity = 1,
  materialId = null,
  filamentBrand = null,
  colorName = null,
  tech = null,
  weightGrams = null,
  estTimeHours = null,
  deadline = null,
  fulfillment = Fulfillment.EITHER,
  budgetMin = null,
  budgetMax = null,
  budgetMinCents = undefined,
  budgetMaxCents = undefined,
  currency = 'USD',
  city = null,
  country = null,
  lat = null,
  lng = null,
  offerCount = 0,
  acceptedOfferId = null,
  acceptedMakerId = null,
  createdAt = null,
  updatedAt = null,
  completedAt = null,
  cancelledAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!requesterId) issues.push({ field: 'requesterId', message: 'A request needs a requester.' });

  const titleValue = String(title ?? '').trim();
  if (titleValue.length < MIN_TITLE || titleValue.length > MAX_TITLE) {
    issues.push({ field: 'title', message: `Say what you need in ${MIN_TITLE} to ${MAX_TITLE} characters.` });
  }

  const notesValue = String(notes ?? '').trim();
  if (notesValue.length > MAX_NOTES) issues.push({ field: 'notes', message: 'Those notes are too long.' });

  const quantityValue = Number(quantity ?? 1);
  if (!Number.isInteger(quantityValue) || quantityValue < 1 || quantityValue > 10_000) {
    issues.push({ field: 'quantity', message: 'Quantity is a whole number between 1 and 10,000.' });
  }

  // A deadline in the past is a form nobody can satisfy. It is checked against the
  // *date*, not the instant, so "today" is still allowed from any time zone.
  if (deadline) {
    const due = new Date(deadline);
    if (Number.isNaN(due.getTime())) {
      issues.push({ field: 'deadline', message: 'That is not a date.' });
    }
  }

  let minCents = budgetMinCents;
  let maxCents = budgetMaxCents;
  let currencyValue = currency;
  try {
    if (minCents === undefined) minCents = toCents(budgetMin, { field: 'budgetMin' });
    if (maxCents === undefined) maxCents = toCents(budgetMax, { field: 'budgetMax' });
    currencyValue = makeCurrency(currency);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }

  if (minCents != null && maxCents != null && minCents > maxCents) {
    issues.push({ field: 'budgetMax', message: 'The top of the budget cannot be below the bottom.' });
  }

  // Coordinates are all-or-nothing: half a position is worse than none, because it
  // silently places everything on the equator.
  const hasLat = lat !== null && lat !== undefined && lat !== '';
  const hasLng = lng !== null && lng !== undefined && lng !== '';
  if (hasLat !== hasLng) {
    issues.push({ field: 'lat', message: 'Send both a latitude and a longitude, or neither.' });
  }
  if (hasLat && (Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180)) {
    issues.push({ field: 'lat', message: 'That is not a point on Earth.' });
  }

  if (issues.length) throw new DomainValidationError(issues);

  const isTerminal = status === RequestStatus.COMPLETED || status === RequestStatus.CANCELLED;

  return Object.freeze({
    id,
    requesterId,
    title: titleValue,
    notes: notesValue,
    status,
    quantity: quantityValue,
    materialId,
    filamentBrand,
    colorName,
    tech,
    weightGrams: weightGrams === null || weightGrams === undefined ? null : Number(weightGrams),
    estTimeHours: estTimeHours === null || estTimeHours === undefined ? null : Number(estTimeHours),
    deadline,
    fulfillment,
    budgetMinCents: minCents ?? null,
    budgetMaxCents: maxCents ?? null,
    currency: currencyValue,
    city,
    country,
    lat: hasLat ? Number(lat) : null,
    lng: hasLng ? Number(lng) : null,
    offerCount,
    acceptedOfferId,
    acceptedMakerId,
    createdAt,
    updatedAt,
    completedAt,
    cancelledAt,
    deletedAt,

    isDeleted: () => Boolean(deletedAt),
    isTerminal: () => isTerminal,
    isOpenForOffers: () => OPEN_STATUSES.includes(status),
    isRequester: (userId) => Boolean(userId) && userId === requesterId,
    isAcceptedMaker: (userId) => Boolean(userId) && userId === acceptedMakerId,

    /** The requester, or a platform moderator cleaning up. */
    canBeEditedBy: (user) =>
      Boolean(user) &&
      (user.id === requesterId || user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR),

    /** Both sides of an accepted job can move it along; only they can. */
    isParty: (userId) =>
      Boolean(userId) && (userId === requesterId || userId === acceptedMakerId),
  });
}

/**
 * May this request move to that status, and may this person move it?
 *
 * Who may do what differs by rung, which is the part a generic state machine cannot
 * express: a maker may start printing and mark it done; only the requester may cancel
 * or re-open.
 */
export function assertTransition({ request, to, userId }) {
  if (!request) throw new DomainError('That request does not exist.', 'REQUEST_NOT_FOUND');
  if (request.isDeleted()) throw new DomainError('That request does not exist.', 'REQUEST_NOT_FOUND');

  if (!request.isParty(userId)) {
    throw new DomainError('Only the people on this job can change it.', 'NOT_REQUEST_PARTY');
  }

  const allowed = REQUEST_TRANSITIONS[request.status] ?? [];
  if (!allowed.includes(to)) {
    const say = (value) => value.replace('_', ' ');
    throw new DomainError(
      `A request cannot go from ${say(request.status)} to ${say(to)}.`,
      'REQUEST_TRANSITION_INVALID',
    );
  }

  const requesterOnly = [RequestStatus.CANCELLED, RequestStatus.OPEN, RequestStatus.ACCEPTED];
  if (requesterOnly.includes(to) && !request.isRequester(userId)) {
    throw new DomainError('Only the person who asked can do that.', 'NOT_REQUEST_OWNER');
  }
}

/** Offers close the moment a request stops taking them. */
export function assertAcceptsOffers({ request, makerId }) {
  if (!request) throw new DomainError('That request does not exist.', 'REQUEST_NOT_FOUND');
  if (request.isDeleted()) throw new DomainError('That request does not exist.', 'REQUEST_NOT_FOUND');
  if (request.isRequester(makerId)) {
    throw new DomainError('You cannot bid on your own request.', 'CANNOT_OFFER_OWN_REQUEST');
  }
  if (!request.isOpenForOffers()) {
    throw new DomainError('That request is no longer taking offers.', 'REQUEST_CLOSED');
  }
}
