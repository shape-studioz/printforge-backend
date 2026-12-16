/** Request shapes for `/v1/notifications`. */
import { z } from 'zod';
import { NOTIFICATION_TYPES, DEVICE_PLATFORMS } from '../../../../domain/constants/notification.js';

const cursor = z.string().trim().min(1).max(512).optional();

export const listQuery = z.object({
  unreadOnly: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

export const readBody = z
  .object({
    ids: z.array(z.uuid()).max(200).optional(),
    all: z.boolean().optional(),
  })
  .refine((b) => b.all === true || (b.ids?.length ?? 0) > 0, 'Send ids, or all: true.');

export const registerDeviceBody = z.object({
  token: z.string().trim().min(10).max(4096),
  platform: z.enum(DEVICE_PLATFORMS).default('android'),
  appVersion: z.string().trim().max(40).nullish(),
  locale: z.string().trim().max(20).nullish(),
});

export const deviceTokenParam = z.object({ token: z.string().trim().min(10).max(4096) });

export const preferenceBody = z
  .object({
    type: z.enum(NOTIFICATION_TYPES),
    inApp: z.boolean().optional(),
    push: z.boolean().optional(),
  })
  .refine((b) => b.inApp !== undefined || b.push !== undefined, 'Say what to change.');
