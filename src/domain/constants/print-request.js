/**
 * The life of a print request.
 *
 * The ladder is the app's `nextStatus()` exactly: a job moves forward one rung at a
 * time, and `cancelled` is reachable from anywhere before `completed`. Encoding it as
 * data rather than as a chain of `if`s means the API and the client can never disagree
 * about what comes next, and adding a rung is one line.
 */

export const RequestStatus = Object.freeze({
  OPEN: 'open',
  IN_DISCUSSION: 'in_discussion',
  ACCEPTED: 'accepted',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const REQUEST_STATUSES = Object.values(RequestStatus);

/** What may follow what. A terminal state has an empty list, not a missing key. */
export const REQUEST_TRANSITIONS = Object.freeze({
  [RequestStatus.OPEN]: [RequestStatus.IN_DISCUSSION, RequestStatus.ACCEPTED, RequestStatus.CANCELLED],
  [RequestStatus.IN_DISCUSSION]: [RequestStatus.ACCEPTED, RequestStatus.OPEN, RequestStatus.CANCELLED],
  [RequestStatus.ACCEPTED]: [RequestStatus.IN_PROGRESS, RequestStatus.CANCELLED],
  [RequestStatus.IN_PROGRESS]: [RequestStatus.COMPLETED, RequestStatus.CANCELLED],
  [RequestStatus.COMPLETED]: [],
  [RequestStatus.CANCELLED]: [],
});

/** Before this point the request is still taking offers and is still editable. */
export const OPEN_STATUSES = Object.freeze([RequestStatus.OPEN, RequestStatus.IN_DISCUSSION]);

export const OfferStatus = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  WITHDRAWN: 'withdrawn',
});

export const OFFER_STATUSES = Object.values(OfferStatus);

/** An offer still in play: it can be accepted, declined or withdrawn. */
export const LIVE_OFFER_STATUSES = Object.freeze([OfferStatus.PENDING, OfferStatus.ACCEPTED]);

export const Fulfillment = Object.freeze({
  PICKUP: 'pickup',
  SHIP: 'ship',
  EITHER: 'either',
});

export const FULFILLMENTS = Object.values(Fulfillment);

/** How the board is ordered. */
export const RequestSort = Object.freeze({
  RECENT: 'recent',
  DEADLINE: 'deadline',
  BUDGET: 'budget',
  NEAREST: 'nearest',
});

export const REQUEST_SORTS = Object.values(RequestSort);

export const MAX_RADIUS_KM = 500;
