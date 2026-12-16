/**
 * Print requests and the offers on them.
 *
 * Offers share this port because they have no life of their own: an offer is only ever
 * read through the request it is on, and every write to one moves something on the
 * request in the same transaction.
 */
import { definePort } from './define-port.js';

export const PrintRequestRepositoryPort = definePort('PrintRequestRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'list',
  'listForRequester',
  'listForMaker',
  'setStatus',
  'setAcceptedOffer',

  'createOffer',
  'findOfferById',
  'findOfferByMaker',
  'listOffers',
  'listOffersByMaker',
  'setOfferStatus',
  'declineOtherOffers',
  'adjustOfferCount',
]);
