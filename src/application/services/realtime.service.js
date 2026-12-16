/**
 * Pushing an event to whoever is connected, as a use case sees it.
 *
 * Nothing here says "Socket.IO". A use case says "this conversation has a new message"
 * and does not know, or care, whether anyone is listening — which is what lets the
 * whole messaging feature be tested over plain HTTP with a fake that records calls.
 *
 * Every method is fire-and-forget by contract: a realtime push that fails must never
 * fail the write that caused it. The message is in the database; the socket is a
 * courtesy.
 */
import { definePort } from '../repositories/define-port.js';

export const RealtimeServicePort = definePort('RealtimeService', [
  'emitToConversation',
  'emitToUser',
  'isConnected',
]);
