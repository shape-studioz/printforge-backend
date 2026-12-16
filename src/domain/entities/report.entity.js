/**
 * A report, and the rules about who may file one and how it may be closed.
 *
 * Reporting your own content is not an error worth a special screen, but it is noise in
 * a queue a human reads, so it is refused here.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import {
  REPORT_TARGETS,
  REPORT_REASONS,
  REPORT_STATUSES,
  RESOLUTIONS,
  URGENT_REASONS,
  OPEN_REPORT_STATUSES,
  REMOVABLE_TARGETS,
  Resolution,
  ReportStatus,
} from '../constants/moderation.js';

const MAX_DETAILS = 2_000;

export function makeReport({
  id = null,
  reporterId,
  targetType,
  targetId,
  targetOwnerId = null,
  reason,
  details = '',
  status = ReportStatus.OPEN,
  resolution = null,
  resolutionNote = '',
  handledBy = null,
  handledAt = null,
  createdAt = null,
  updatedAt = null,
} = {}) {
  const issues = [];

  if (!reporterId) issues.push({ field: 'reporterId', message: 'A report has a reporter.' });
  if (!REPORT_TARGETS.includes(targetType)) {
    issues.push({ field: 'targetType', message: 'That is not something you can report.' });
  }
  if (!targetId) issues.push({ field: 'targetId', message: 'Say what you are reporting.' });
  if (!REPORT_REASONS.includes(reason)) {
    issues.push({ field: 'reason', message: 'Pick a reason.' });
  }
  if (!REPORT_STATUSES.includes(status)) {
    issues.push({ field: 'status', message: 'That is not a report state.' });
  }
  if (resolution !== null && !RESOLUTIONS.includes(resolution)) {
    issues.push({ field: 'resolution', message: 'That is not an outcome.' });
  }

  const detailsValue = String(details ?? '').trim();
  if (detailsValue.length > MAX_DETAILS) {
    issues.push({ field: 'details', message: 'That is more detail than the form takes.' });
  }

  if (issues.length) throw new DomainValidationError(issues);

  if (targetOwnerId && targetOwnerId === reporterId) {
    throw new DomainError('You cannot report your own content.', 'REPORT_SELF');
  }

  return Object.freeze({
    id,
    reporterId,
    targetType,
    targetId,
    targetOwnerId,
    reason,
    details: detailsValue,
    status,
    resolution,
    resolutionNote: String(resolutionNote ?? '').trim(),
    handledBy,
    handledAt,
    createdAt,
    updatedAt,

    isOpen: () => OPEN_REPORT_STATUSES.includes(status),
    isUrgent: () => URGENT_REASONS.includes(reason),
  });
}

/** A closed report cannot be closed again — the second moderator is looking at a stale list. */
export function assertResolvable(report) {
  if (!report) throw new DomainError('That report does not exist.', 'REPORT_NOT_FOUND');
  if (!OPEN_REPORT_STATUSES.includes(report.status)) {
    throw new DomainError('That report has already been dealt with.', 'REPORT_CLOSED');
  }
}

/** Removal applies to a piece of content. "Remove this user" means suspend them. */
export function assertRemovable(targetType) {
  if (!REMOVABLE_TARGETS.includes(targetType)) {
    throw new DomainError(
      'That kind of report is closed by suspending the account, not by removing a post.',
      'TARGET_NOT_REMOVABLE',
    );
  }
}

/** The status a resolution implies, so the two can never be set to disagree. */
export function statusFor(resolution) {
  return resolution === Resolution.NO_ACTION ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
}
