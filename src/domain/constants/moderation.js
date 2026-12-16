/** Reports, the queue they sit in, and what a moderator can do about them. */

export const ReportTarget = Object.freeze({
  POST: 'post',
  ANSWER: 'answer',
  COMMENT: 'comment',
  USER: 'user',
  COMMUNITY: 'community',
  PRINT_REQUEST: 'print_request',
  MESSAGE: 'message',
});

export const REPORT_TARGETS = Object.values(ReportTarget);

/** The targets a moderator can take down in place. A user is suspended, not removed. */
export const REMOVABLE_TARGETS = Object.freeze([
  ReportTarget.POST,
  ReportTarget.ANSWER,
  ReportTarget.COMMENT,
]);

export const ReportReason = Object.freeze({
  SPAM: 'spam',
  HARASSMENT: 'harassment',
  HATE: 'hate',
  SEXUAL: 'sexual',
  VIOLENCE: 'violence',
  SELF_HARM: 'self_harm',
  MISINFORMATION: 'misinformation',
  OFF_TOPIC: 'off_topic',
  SCAM: 'scam',
  IMPERSONATION: 'impersonation',
  OTHER: 'other',
});

export const REPORT_REASONS = Object.values(ReportReason);

/**
 * The reasons that mean "someone may be in danger" rather than "this is annoying".
 *
 * They jump the queue. A spam post can wait an hour; a self-harm report cannot, and
 * sorting strictly by age buries it under forty complaints about a cross-post.
 */
export const URGENT_REASONS = Object.freeze([
  ReportReason.SELF_HARM,
  ReportReason.VIOLENCE,
  ReportReason.HARASSMENT,
  ReportReason.HATE,
]);

export const ReportStatus = Object.freeze({
  OPEN: 'open',
  REVIEWING: 'reviewing',
  RESOLVED: 'resolved',
  DISMISSED: 'dismissed',
});

export const REPORT_STATUSES = Object.values(ReportStatus);

export const OPEN_REPORT_STATUSES = Object.freeze([ReportStatus.OPEN, ReportStatus.REVIEWING]);

export const Resolution = Object.freeze({
  NO_ACTION: 'no_action',
  CONTENT_REMOVED: 'content_removed',
  USER_WARNED: 'user_warned',
  USER_SUSPENDED: 'user_suspended',
});

export const RESOLUTIONS = Object.values(Resolution);

/** Which resolutions close a report as handled rather than as nothing-to-do. */
export const RESOLVING_OUTCOMES = Object.freeze([
  Resolution.CONTENT_REMOVED,
  Resolution.USER_WARNED,
  Resolution.USER_SUSPENDED,
]);

export const ModeratorRole = Object.freeze({ MODERATOR: 'moderator', ADMIN: 'admin' });

export const MODERATOR_ROLES = Object.values(ModeratorRole);

export const MAX_SUSPENSION_DAYS = 3650;
