/** The print-requests group's composition root. */
import { makeCreatePrintRequest } from './create-print-request.js';
import { makeGetPrintRequest } from './get-print-request.js';
import { makeListPrintRequests } from './list-print-requests.js';
import { makeListMyPrintRequests } from './list-my-print-requests.js';
import { makeUpdatePrintRequest } from './update-print-request.js';
import { makeCancelPrintRequest } from './cancel-print-request.js';
import { makeSetRequestStatus } from './set-request-status.js';
import { makeMakeOffer } from './make-offer.js';
import { makeListOffers } from './list-offers.js';
import { makeListMyOffers } from './list-my-offers.js';
import { makeAcceptOffer } from './accept-offer.js';
import { makeRespondToOffer } from './respond-to-offer.js';

export function makePrintRequestUseCases({
  printRequestRepository,
  catalogRepository,
  userRepository,
  auditRepository,
  transaction,
  media,
  openConversation = null,
  notify,
  logger = null,
}) {
  return {
    createPrintRequest: makeCreatePrintRequest({
      printRequestRepository,
      catalogRepository,
      attachMedia: media.attachMedia,
      listEntityMedia: media.listEntityMedia,
    }),
    getPrintRequest: makeGetPrintRequest({
      printRequestRepository,
      listEntityMedia: media.listEntityMedia,
    }),
    listPrintRequests: makeListPrintRequests({ printRequestRepository }),
    listMyPrintRequests: makeListMyPrintRequests({ printRequestRepository }),
    updatePrintRequest: makeUpdatePrintRequest({ printRequestRepository }),
    cancelPrintRequest: makeCancelPrintRequest({ printRequestRepository, auditRepository, transaction }),
    setRequestStatus: makeSetRequestStatus({
      printRequestRepository,
      userRepository,
      auditRepository,
      transaction,
      notify,
    }),
    makeOffer: makeMakeOffer({ printRequestRepository, transaction, notify }),
    listOffers: makeListOffers({ printRequestRepository }),
    listMyOffers: makeListMyOffers({ printRequestRepository }),
    acceptOffer: makeAcceptOffer({
      printRequestRepository,
      auditRepository,
      transaction,
      openConversation,
      notify,
      logger,
    }),
    respondToOffer: makeRespondToOffer({ printRequestRepository, transaction }),
  };
}
