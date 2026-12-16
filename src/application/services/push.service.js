/**
 * Pushing to a device, as a use case sees it.
 *
 * Nothing here says "Firebase". A use case asks for a notification to reach a list of
 * tokens and gets back which of them are dead — that is the whole contract, and it is
 * what lets the fan-out retire a token without knowing who delivered the verdict.
 *
 * Like realtime, this is fire-and-forget by contract: a push that fails must never fail
 * the action that triggered it.
 */
import { definePort } from '../repositories/define-port.js';

export const PushServicePort = definePort('PushService', ['isConfigured', 'sendToTokens']);
