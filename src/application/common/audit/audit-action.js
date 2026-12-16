/**
 * The vocabulary of the audit trail.
 *
 * Constants rather than string literals, so a typo is a crash at import time and not a
 * row nobody can find six months later during an incident.
 */
export const AuditAction = Object.freeze({
  LOGIN_SUCCEEDED: 'auth.login.succeeded',
  LOGIN_FAILED: 'auth.login.failed',
  REGISTERED: 'auth.registered',
  GOOGLE_SIGN_IN: 'auth.google.sign_in',
  TOKEN_REFRESHED: 'auth.token.refreshed',
  TOKEN_REUSE_DETECTED: 'auth.token.reuse_detected',
  LOGGED_OUT: 'auth.logout',
  LOGGED_OUT_ALL: 'auth.logout_all',
  PASSWORD_CHANGED: 'auth.password.changed',
  PASSWORD_RESET_REQUESTED: 'auth.password.reset_requested',
  PASSWORD_RESET_COMPLETED: 'auth.password.reset_completed',
  EMAIL_VERIFIED: 'auth.email.verified',
  ACCOUNT_DELETED: 'account.deleted',
  ACCOUNT_SUSPENDED: 'account.suspended',
  PROFILE_UPDATED: 'account.profile.updated',
  MEDIA_UPLOAD_STARTED: 'media.upload.started',
  MEDIA_UPLOAD_COMMITTED: 'media.upload.committed',
  MEDIA_DELETED: 'media.deleted',

  POST_CREATED: 'post.created',
  POST_DELETED: 'post.deleted',
  ANSWER_DELETED: 'answer.deleted',
  ANSWER_ACCEPTED: 'answer.accepted',
  ANSWER_UNACCEPTED: 'answer.unaccepted',
  COMMENT_DELETED: 'comment.deleted',
  USER_FOLLOWED: 'user.followed',
  USER_UNFOLLOWED: 'user.unfollowed',

  COMMUNITY_CREATED: 'community.created',
  COMMUNITY_DELETED: 'community.deleted',
  COMMUNITY_MEMBERSHIP_CHANGED: 'community.membership_changed',

  PRINT_REQUEST_CANCELLED: 'print_request.cancelled',
  PRINT_REQUEST_STATUS_CHANGED: 'print_request.status_changed',
  PRINT_OFFER_ACCEPTED: 'print_offer.accepted',

  REPORT_CREATED: 'report.created',
  REPORT_CLAIMED: 'report.claimed',
  REPORT_RESOLVED: 'report.resolved',
  CONTENT_RESTORED: 'content.restored',
  USER_BLOCKED: 'user.blocked',
  USER_UNBLOCKED: 'user.unblocked',
  ACCOUNT_UNSUSPENDED: 'account.unsuspended',
});

export const AuditOutcome = Object.freeze({
  SUCCESS: 'success',
  FAILURE: 'failure',
  DENIED: 'denied',
});
