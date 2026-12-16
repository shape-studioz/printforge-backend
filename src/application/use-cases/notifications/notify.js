/**
 * The fan-out. Everything that notifies anyone goes through here.
 *
 * It is a use case rather than a service because it makes product decisions: whether
 * this person wants to hear about this, whether it folds into a line they already have,
 * and what the words are. Those belong above the adapters, not inside them.
 *
 * Three rules it enforces that nothing else should have to think about:
 *
 *  1. Nobody is notified about their own action.
 *  2. A muted type is not written at all — in-app and push are separate switches.
 *  3. A failure anywhere in here is swallowed. The like, the answer, the message have
 *     already happened; a notification that cannot be written must not undo them.
 */
import {
  makeNotification,
  describeNotification,
} from '../../../domain/entities/notification.entity.js';
import { GROUP_WINDOW_HOURS } from '../../../domain/constants/notification.js';
import { RealtimeEvent } from '../../../domain/constants/conversation.js';
import { notificationMapper } from '../../mappers/index.js';

export function makeNotify({ notificationRepository, realtime, push, logger }) {
  /** On by default: a preferences row exists only for a switch someone turned off. */
  async function allows(userId, type) {
    const rows = await notificationRepository.getPreferences(userId);
    const row = rows.find((r) => r.type === type);
    return { inApp: row ? row.in_app : true, push: row ? row.push : true };
  }

  return async function notify({
    userId,
    actorId = null,
    actorName = null,
    type,
    entityType = null,
    entityId = null,
    subject = null,
    data = null,
    pushable = true,
    // `false` means "buzz, but keep no line in the feed". Messages use it: the
    // conversation list is already that feed, and a second copy would mean clearing the
    // same thing twice.
    feed = true,
  }) {
    try {
      if (!userId || userId === actorId) return null;

      const stored = await allows(userId, type);
      const preference = { inApp: stored.inApp && feed, push: stored.push };
      if (!preference.inApp && !preference.push) return null;

      const draft = makeNotification({ userId, actorId, type, entityType, entityId });

      // Fold into an unread line of the same kind if there is one. "Alice and 4 others
      // liked your print" is one interruption; five rows is five.
      const existing = draft.isGrouped()
        ? await notificationRepository.findGroupable({
            userId,
            groupKey: draft.groupKey,
            withinHours: GROUP_WINDOW_HOURS,
          })
        : null;

      const count = existing ? (existing.actor_count ?? 1) + 1 : 1;
      const words = describeNotification({ type, actorName, count, subject });

      let saved;
      if (existing) {
        await notificationRepository.mergeInto({
          id: existing.id,
          actorId,
          title: words.title,
          body: words.body,
        });
        saved = await notificationRepository.findById(existing.id);
      } else {
        if (!preference.inApp) {
          // Push-only: the switch says "buzz me but do not keep a line about it".
          await deliverPush({ userId, words, type, entityType, entityId, data, preference });
          return null;
        }
        const created = await notificationRepository.create(
          makeNotification({
            userId,
            actorId,
            type,
            entityType,
            entityId,
            groupKey: draft.groupKey,
            title: words.title,
            body: words.body,
            data,
          }),
        );
        saved = await notificationRepository.findById(created.id);
      }

      const payload = notificationMapper.toApiNotification(saved);

      try {
        realtime.emitToUser(userId, RealtimeEvent.NOTIFICATION_NEW, payload);
      } catch (err) {
        logger?.warn?.({ err, userId }, 'realtime notification push failed');
      }

      if (pushable) {
        await deliverPush({ userId, words, type, entityType, entityId, data, preference });
      }

      return payload;
    } catch (err) {
      // The thing that caused this has already happened and is already saved.
      logger?.warn?.({ err, userId, type }, 'could not write a notification');
      return null;
    }
  };

  async function deliverPush({ userId, words, type, entityType, entityId, data, preference }) {
    if (!preference.push || !push.isConfigured()) return;

    const devices = await notificationRepository.listDevices(userId);
    if (!devices.length) return;

    const { failures } = await push.sendToTokens({
      tokens: devices.map((d) => d.token),
      title: words.title,
      body: words.body,
      data: { type, entityType, entityId, ...(data ?? {}) },
      // One collapse key per thing: a phone that was off does not wake up to forty
      // identical banners about the same post.
      collapseKey: entityId ? `${type}:${entityId}` : type,
    });

    for (const failure of failures) {
      await notificationRepository.markDeviceFailed({
        token: failure.token,
        permanent: failure.permanent,
      });
    }
  }
}
