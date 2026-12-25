/**
 * What the app tells people about.
 *
 * The list is deliberately short. Every type here is something a person would want to
 * be interrupted for; everything else belongs in the feed, where they will find it when
 * they look. An app that buzzes about likes is an app people turn off.
 */

export const NotificationType = Object.freeze({
  ANSWER_RECEIVED: 'answer.received',
  ANSWER_ACCEPTED: 'answer.accepted',
  COMMENT_RECEIVED: 'comment.received',
  COMMENT_REPLY: 'comment.reply',
  POST_LIKED: 'post.liked',
  NEW_FOLLOWER: 'user.followed',
  FOLLOW_REQUEST: 'user.follow_request',
  FOLLOW_ACCEPTED: 'user.follow_accepted',
  MESSAGE_RECEIVED: 'message.received',
  OFFER_RECEIVED: 'offer.received',
  OFFER_ACCEPTED: 'offer.accepted',
  OFFER_DECLINED: 'offer.declined',
  REQUEST_STATUS_CHANGED: 'request.status_changed',
  COMMUNITY_JOIN_REQUEST: 'community.join_request',
  COMMUNITY_JOIN_APPROVED: 'community.join_approved',
  // A takedown nobody is told about is indistinguishable from a bug.
  MODERATION: 'moderation.action',
});

export const NOTIFICATION_TYPES = Object.values(NotificationType);

/**
 * Which types collapse, and on what.
 *
 * "Fifty people liked your print" is one line; "fifty people answered your question" is
 * not — each answer is a thing to read. So grouping is per type and per entity, and
 * types that are not listed never merge.
 */
export const GROUPED_TYPES = Object.freeze([
  NotificationType.POST_LIKED,
  NotificationType.NEW_FOLLOWER,
  NotificationType.COMMENT_RECEIVED,
]);

/**
 * How long an unread notification stays open to being merged into.
 *
 * A like an hour later joining a line from this morning reads as a lie about when it
 * happened. Six hours is long enough to collapse a burst and short enough to stay
 * honest.
 */
export const GROUP_WINDOW_HOURS = 6;

/** The feed's day buckets, computed by the server so every client agrees. */
export const NotificationBucket = Object.freeze({
  TODAY: 'today',
  THIS_WEEK: 'this_week',
  EARLIER: 'earlier',
});

export const DevicePlatform = Object.freeze({
  ANDROID: 'android',
  IOS: 'ios',
  WEB: 'web',
});

export const DEVICE_PLATFORMS = Object.values(DevicePlatform);

/** Give up on a token after this many consecutive failures that are not `UNREGISTERED`. */
export const MAX_PUSH_FAILURES = 5;
