/**
 * Request shapes for `/v1/conversations`.
 *
 * `clientMessageId` is the client's own id for the bubble it already drew. It is the
 * one field here that exists purely so a retry on a flaky connection does not send the
 * message twice.
 */
import { z } from 'zod';
import { CONVERSATION_TYPES, MAX_GROUP_PARTICIPANTS, MAX_MESSAGE_LENGTH } from '../../../../domain/constants/conversation.js';

const cursor = z.string().trim().min(1).max(512).optional();
const limit = z.coerce.number().int().min(1).max(50).default(20);

export const openConversationBody = z.object({
  type: z.enum(CONVERSATION_TYPES).default('direct'),
  participantIds: z.array(z.uuid()).min(1).max(MAX_GROUP_PARTICIPANTS),
  title: z.string().trim().min(1).max(120).nullish(),
  communityId: z.uuid().nullish(),
  printRequestId: z.uuid().nullish(),
});

export const sendMessageBody = z
  .object({
    body: z.string().max(MAX_MESSAGE_LENGTH).default(''),
    mediaIds: z.array(z.uuid()).max(10).default([]),
    clientMessageId: z.string().trim().min(1).max(64).nullish(),
  })
  .refine(
    (m) => m.body.trim().length > 0 || m.mediaIds.length > 0,
    'Write something or attach a file.',
  );

export const messagesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor,
});

export const readBody = z.object({ upToMessageId: z.uuid().nullish() });

export const participationBody = z
  .object({
    muted: z.boolean().optional(),
    leave: z.boolean().optional(),
  })
  .refine((b) => b.muted !== undefined || b.leave !== undefined, 'Say what to change.');

export const pageQuery = z.object({ limit, cursor });
export const communityIdParam = z.object({ communityId: z.uuid() });
export const conversationIdParam = z.object({ conversationId: z.uuid() });
export const messageIdParam = z.object({ messageId: z.uuid() });
