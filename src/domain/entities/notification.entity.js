/**
 * One line in the notification feed.
 *
 * The copy ("Alice answered your question") is built here rather than on the client:
 * a push notification has to carry the same words as the in-app line, and a client that
 * composes its own would drift from the one that arrives while the app is closed.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import {
  NotificationType,
  GROUPED_TYPES,
  NotificationBucket,
} from '../constants/notification.js';

const MAX_TITLE = 200;
const MAX_BODY = 500;

export function makeNotification({
  id = null,
  userId,
  actorId = null,
  type,
  entityType = null,
  entityId = null,
  groupKey = null,
  title = '',
  body = '',
  data = null,
  actorCount = 1,
  readAt = null,
  createdAt = null,
} = {}) {
  const issues = [];

  if (!userId) issues.push({ field: 'userId', message: 'A notification needs a recipient.' });
  if (!type) issues.push({ field: 'type', message: 'A notification needs a type.' });

  // Nobody is told about their own doing. This is the rule that, when missed, makes an
  // app buzz at you for liking your own post.
  if (actorId && actorId === userId) {
    throw new DomainError('Nobody is notified about their own action.', 'NOTIFICATION_SELF');
  }

  const titleValue = String(title ?? '').trim().slice(0, MAX_TITLE);
  const bodyValue = String(body ?? '').trim().slice(0, MAX_BODY);

  if (issues.length) throw new DomainValidationError(issues);

  const key = groupKey ?? (GROUPED_TYPES.includes(type) && entityId ? `${type}:${entityId}` : null);

  return Object.freeze({
    id,
    userId,
    actorId,
    type,
    entityType,
    entityId,
    groupKey: key,
    title: titleValue,
    body: bodyValue,
    data,
    actorCount,
    readAt,
    createdAt,

    isRead: () => Boolean(readAt),
    isGrouped: () => Boolean(key),
  });
}

/**
 * Which bucket a notification falls into, decided by the server.
 *
 * On the client this is three time-zone bugs waiting to happen, and each client would
 * get a different one.
 */
export function bucketFor(createdAt, now = new Date()) {
  const age = now.getTime() - new Date(createdAt).getTime();
  const day = 24 * 60 * 60 * 1000;
  if (age < day) return NotificationBucket.TODAY;
  if (age < 7 * day) return NotificationBucket.THIS_WEEK;
  return NotificationBucket.EARLIER;
}

/**
 * The words, in one place.
 *
 * `count` is how many people are behind a grouped line. The plural form matters more
 * than it looks: "2 others liked your print" is the line people read most often.
 */
export function describeNotification({ type, actorName, count = 1, subject = null }) {
  const others = count > 2 ? ` and ${count - 1} others` : count === 2 ? ' and 1 other' : '';
  const who = `${actorName ?? 'Someone'}${others}`;
  const about = subject ? ` “${trim(subject)}”` : '';

  switch (type) {
    case NotificationType.ANSWER_RECEIVED:
      return { title: 'New answer', body: `${who} answered your question${about}.` };
    case NotificationType.ANSWER_ACCEPTED:
      return { title: 'Your answer solved it', body: `${who} marked your answer as the fix${about}.` };
    case NotificationType.COMMENT_RECEIVED:
      return { title: 'New comment', body: `${who} commented on your post${about}.` };
    case NotificationType.COMMENT_REPLY:
      return { title: 'New reply', body: `${who} replied to your comment.` };
    case NotificationType.POST_LIKED:
      return { title: 'New like', body: `${who} liked your post${about}.` };
    case NotificationType.NEW_FOLLOWER:
      return { title: 'New follower', body: `${who} started following you.` };
    case NotificationType.FOLLOW_REQUEST:
      return { title: 'Follow request', body: `${who} asked to follow you.` };
    case NotificationType.FOLLOW_ACCEPTED:
      return { title: 'Request accepted', body: `${who} accepted your follow request.` };
    case NotificationType.MESSAGE_RECEIVED:
      return { title: actorName ?? 'New message', body: subject ? trim(subject) : 'Sent you a message.' };
    case NotificationType.OFFER_RECEIVED:
      return { title: 'New offer', body: `${who} offered to print${about}.` };
    case NotificationType.OFFER_ACCEPTED:
      return { title: 'Offer accepted', body: `${who} accepted your offer${about}.` };
    case NotificationType.OFFER_DECLINED:
      return { title: 'Offer declined', body: `${who} went with someone else${about}.` };
    case NotificationType.REQUEST_STATUS_CHANGED:
      return { title: 'Job updated', body: `${who} updated${about}.` };
    case NotificationType.COMMUNITY_JOIN_REQUEST:
      return { title: 'Join request', body: `${who} asked to join${about}.` };
    case NotificationType.COMMUNITY_JOIN_APPROVED:
      return { title: 'You are in', body: `You were approved to join${about}.` };
    case NotificationType.MODERATION:
      return {
        title: 'Content removed',
        body: 'Something you posted was removed after a report. Tap to see why.',
      };
    default:
      return { title: 'Printforge', body: `${who} did something.` };
  }
}

function trim(value, max = 60) {
  const text = String(value ?? '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
