/** Request shapes for `/v1/reports`, blocking, and `/v1/admin`. */
import { z } from 'zod';
import {
  REPORT_TARGETS,
  REPORT_REASONS,
  REPORT_STATUSES,
  RESOLUTIONS,
  MAX_SUSPENSION_DAYS,
} from '../../../../domain/constants/moderation.js';

const cursor = z.string().trim().min(1).max(512).optional();

export const reportIdParam = z.object({ reportId: z.uuid() });
export const userIdParam = z.object({ userId: z.uuid() });

export const createReportBody = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(2000).default(''),
});

export const listMineQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

/** A toggle, like every other switch in this API: PUT with a boolean. */
export const blockBody = z.object({
  blocked: z.boolean(),
  reason: z.string().trim().max(500).nullish(),
});

export const listBlockedQuery = listMineQuery;

export const listReportsQuery = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  targetType: z.enum(REPORT_TARGETS).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});

export const resolveBody = z.object({
  resolution: z.enum(RESOLUTIONS),
  note: z.string().trim().max(2000).default(''),
});

export const restoreBody = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
});

export const suspendBody = z.object({
  reason: z.string().trim().min(1).max(500),
  /** Omitted means indefinite — allowed, but the exception rather than the default. */
  days: z.coerce.number().int().min(1).max(MAX_SUSPENSION_DAYS).nullish(),
});

export const auditQuery = z.object({
  actorId: z.uuid().optional(),
  action: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
