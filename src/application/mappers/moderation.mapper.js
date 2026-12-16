/**
 * Report rows → the API.
 *
 * Two shapes, because two audiences. The person who filed a report sees that it was
 * received and what came of it, and nothing about the account they reported — telling
 * them "that user was suspended" turns the queue into a scoreboard. A moderator sees
 * the whole row.
 */
import { URGENT_REASONS } from '../../domain/constants/moderation.js';

export function toApiReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    details: row.details ?? '',
    status: row.status,
    // Deliberately not `resolution`: what happened to someone else's account is theirs.
    handled: Boolean(row.handled_at),
    createdAt: row.created_at,
  };
}

export function toModeratorReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    urgent: URGENT_REASONS.includes(row.reason),
    details: row.details ?? '',
    status: row.status,
    resolution: row.resolution ?? null,
    resolutionNote: row.resolution_note ?? '',
    reporter: row.reporter_id
      ? {
          id: row.reporter_id,
          displayName: row.reporter_display_name,
          username: row.reporter_username,
        }
      : null,
    targetOwner: row.target_owner_id
      ? {
          id: row.target_owner_id,
          displayName: row.owner_display_name,
          username: row.owner_username,
          status: row.owner_status,
        }
      : null,
    // How many people have flagged the same thing — one annoyed reader reads very
    // differently from nine.
    targetReportCount: row.target_report_count === undefined ? null : Number(row.target_report_count),
    handledBy: row.handled_by ? { id: row.handled_by, displayName: row.handler_display_name } : null,
    handledAt: row.handled_at ?? null,
    createdAt: row.created_at,
  };
}

export function toApiBlock(row) {
  if (!row) return null;
  return {
    user: {
      id: row.blocked_id,
      displayName: row.display_name,
      username: row.username,
      photoUrl: row.photo_url ?? null,
    },
    reason: row.reason ?? null,
    createdAt: row.created_at,
  };
}

export function toApiSuspension(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    status: row.status,
    suspendedAt: row.suspended_at ?? null,
    suspendedUntil: row.suspended_until ?? null,
    suspendedReason: row.suspended_reason ?? null,
  };
}
