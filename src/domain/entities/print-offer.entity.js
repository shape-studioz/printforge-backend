/**
 * A maker's offer on a request.
 *
 * A price of zero is allowed — people do print things for free, and refusing it would
 * push "I'll do it for nothing" into the message body where nothing can sort on it.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { OfferStatus } from '../constants/print-request.js';
import { toCents, makeCurrency } from '../value-objects/money.js';

const MAX_MESSAGE = 4_000;

export function makePrintOffer({
  id = null,
  requestId,
  makerId,
  price = null,
  priceCents = undefined,
  currency = 'USD',
  etaDays = null,
  message = '',
  status = OfferStatus.PENDING,
  createdAt = null,
  updatedAt = null,
} = {}) {
  const issues = [];

  if (!requestId) issues.push({ field: 'requestId', message: 'An offer belongs to a request.' });
  if (!makerId) issues.push({ field: 'makerId', message: 'An offer needs a maker.' });

  let cents = priceCents;
  let currencyValue = currency;
  try {
    if (cents === undefined) cents = toCents(price, { field: 'price' });
    currencyValue = makeCurrency(currency);
  } catch (err) {
    if (err instanceof DomainValidationError) issues.push(...err.issues);
    else throw err;
  }
  if (cents === null || cents === undefined) {
    issues.push({ field: 'price', message: 'Name a price.' });
  }

  if (etaDays !== null && etaDays !== undefined) {
    const days = Number(etaDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      issues.push({ field: 'etaDays', message: 'An estimate is a whole number of days, up to a year.' });
    }
  }

  const messageValue = String(message ?? '').trim();
  if (messageValue.length > MAX_MESSAGE) {
    issues.push({ field: 'message', message: 'That message is too long.' });
  }

  if (issues.length) throw new DomainValidationError(issues);

  return Object.freeze({
    id,
    requestId,
    makerId,
    priceCents: cents,
    currency: currencyValue,
    etaDays: etaDays === null || etaDays === undefined ? null : Number(etaDays),
    message: messageValue,
    status,
    createdAt,
    updatedAt,

    isLive: () => status === OfferStatus.PENDING || status === OfferStatus.ACCEPTED,
    isMaker: (userId) => Boolean(userId) && userId === makerId,
  });
}

export function assertCanWithdraw({ offer, userId }) {
  if (!offer) throw new DomainError('That offer does not exist.', 'OFFER_NOT_FOUND');
  if (!offer.isMaker(userId)) {
    throw new DomainError('That is not your offer.', 'NOT_OFFER_MAKER');
  }
  if (offer.status === OfferStatus.ACCEPTED) {
    throw new DomainError(
      'That offer was accepted — talk to the requester before pulling out.',
      'OFFER_ALREADY_ACCEPTED',
    );
  }
  if (offer.status !== OfferStatus.PENDING) {
    throw new DomainError('That offer is no longer open.', 'OFFER_NOT_PENDING');
  }
}
