/**
 * Socket.IO behind `RealtimeServicePort`.
 *
 * Two things live here and nowhere else: the server, and the knowledge that it might
 * not exist. `attach` is called once by the entry point; until then — and in every test
 * that never calls it — every emit is a no-op that returns `false`. That is deliberate:
 * a message is saved by the database, and the socket is a courtesy. Nothing in the
 * application layer may fail because nobody was listening.
 *
 * Rooms:
 *   - `user:<id>`        every one of a person's devices, for notifications and badges
 *   - `conversation:<id>` the people reading one thread right now
 *
 * A socket joins `user:<id>` at handshake and a conversation room only after the
 * membership check — the same check the REST path makes, through the same repository.
 */
import { Server } from 'socket.io';
import { RealtimeServicePort } from '../../../application/services/realtime.service.js';
import { RealtimeEvent } from '../../../domain/constants/conversation.js';

export function makeSocketIoRealtimeService({ logger } = {}) {
  let io = null;
  const log = logger?.child?.({ module: 'realtime' }) ?? logger ?? null;

  const service = {
    /**
     * Start the namespace on an existing HTTP server.
     *
     * @param {import('http').Server} httpServer
     * @param {{tokenService: object, conversationRepository: object, config: object}} deps
     */
    attach(httpServer, { tokenService, conversationRepository, config }) {
      if (io) return io;

      io = new Server(httpServer, {
        path: '/ws',
        serveClient: false,
        cors: { origin: config?.cors?.origins ?? true, credentials: true },
        // A phone on a train loses the socket constantly; a short interval means the
        // server notices rather than holding rooms open for the departed.
        pingInterval: 25_000,
        pingTimeout: 20_000,
      });

      io.use(async (socket, next) => {
        try {
          const token =
            socket.handshake.auth?.token ??
            socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

          if (!token) return next(new Error('UNAUTHENTICATED'));

          const claims = await tokenService.verifyAccessToken(token);
          socket.data.userId = claims.sub;
          socket.join(`user:${claims.sub}`);
          return next();
        } catch {
          // No detail on the wire: a handshake error is read by anyone who can reach
          // the port, and "expired" versus "forged" is not their business.
          return next(new Error('UNAUTHENTICATED'));
        }
      });

      io.on('connection', (socket) => {
        const userId = socket.data.userId;
        log?.debug?.({ userId, socketId: socket.id }, 'socket connected');

        socket.on('conversation:join', async (conversationId, ack) => {
          try {
            const participant = await conversationRepository.getParticipant({
              conversationId,
              userId,
            });
            if (!participant || participant.left_at) {
              ack?.({ ok: false, error: 'NOT_A_PARTICIPANT' });
              return;
            }
            socket.join(`conversation:${conversationId}`);
            ack?.({ ok: true });
          } catch (err) {
            log?.warn?.({ err, userId, conversationId }, 'conversation:join failed');
            ack?.({ ok: false, error: 'JOIN_FAILED' });
          }
        });

        socket.on('conversation:leave', (conversationId, ack) => {
          socket.leave(`conversation:${conversationId}`);
          ack?.({ ok: true });
        });

        /**
         * Typing is the one event that never touches the database.
         *
         * It is worthless a second later, writing it would double the write load of a
         * chat, and `socket.to(...)` already excludes the sender.
         */
        socket.on(RealtimeEvent.TYPING, ({ conversationId, typing } = {}) => {
          if (!conversationId) return;
          if (!socket.rooms.has(`conversation:${conversationId}`)) return;
          socket.to(`conversation:${conversationId}`).emit(RealtimeEvent.TYPING, {
            conversationId,
            userId,
            typing: Boolean(typing),
          });
        });

        socket.on('disconnect', (reason) => {
          log?.debug?.({ userId, socketId: socket.id, reason }, 'socket disconnected');
        });
      });

      log?.info?.({ path: '/ws' }, 'realtime namespace attached');
      return io;
    },

    emitToConversation(conversationId, event, payload) {
      if (!io) return false;
      io.to(`conversation:${conversationId}`).emit(event, payload);
      return true;
    },

    emitToUser(userId, event, payload) {
      if (!io) return false;
      io.to(`user:${userId}`).emit(event, payload);
      return true;
    },

    isConnected() {
      return Boolean(io);
    },

    async close() {
      if (!io) return;
      await io.close();
      io = null;
    },
  };

  RealtimeServicePort.assertImplements(service);
  return service;
}
