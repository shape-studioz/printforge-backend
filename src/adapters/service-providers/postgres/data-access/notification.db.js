/** Notifications, preferences and device tokens, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';

const NOTIFICATION_SELECT = `
  n.id, n.user_id, n.actor_id, n.type, n.entity_type, n.entity_id, n.group_key,
  n.title, n.body, n.data, n.actor_count, n.read_at, n.created_at,
  u.display_name AS actor_display_name, u.username AS actor_username,
  u.photo_url AS actor_photo_url
`;

const NOTIFICATION_JOINS = `
  FROM public.notifications n
  LEFT JOIN public.users u ON u.id = n.actor_id
`;

export function makeNotificationDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create(notification) {
      return one(
        `INSERT INTO public.notifications
           (user_id, actor_id, type, entity_type, entity_id, group_key, title, body, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          notification.userId,
          notification.actorId,
          notification.type,
          notification.entityType,
          notification.entityId,
          notification.groupKey,
          notification.title,
          notification.body,
          notification.data ? JSON.stringify(notification.data) : null,
        ],
      );
    },

    async findById(id) {
      return one(`SELECT ${NOTIFICATION_SELECT} ${NOTIFICATION_JOINS} WHERE n.id = $1`, [id]);
    },

    /**
     * The unread line this one could join.
     *
     * Unread only, and inside the window: merging into something already read would
     * reopen a notification the person has dealt with, and merging into this morning's
     * line at midnight would lie about when it happened.
     */
    async findGroupable({ userId, groupKey, withinHours = 6 }) {
      if (!groupKey) return null;
      return one(
        `SELECT ${NOTIFICATION_SELECT} ${NOTIFICATION_JOINS}
          WHERE n.user_id = $1
            AND n.group_key = $2
            AND n.read_at IS NULL
            AND n.created_at > now() - ($3 || ' hours')::INTERVAL
          ORDER BY n.created_at DESC
          LIMIT 1`,
        [userId, groupKey, String(withinHours)],
      );
    },

    /**
     * Fold a new actor into an existing line.
     *
     * The timestamp moves so the line rises back to the top — that is what makes a
     * burst feel like one event rather than a list that quietly ages.
     */
    async mergeInto({ id, actorId, title, body }) {
      return one(
        `UPDATE public.notifications
            SET actor_count = actor_count + 1,
                actor_id = COALESCE($2, actor_id),
                title = COALESCE($3, title),
                body = COALESCE($4, body),
                created_at = now(),
                updated_at = now()
          WHERE id = $1
          RETURNING id, actor_count`,
        [id, actorId, title, body],
      );
    },

    async list({ userId, unreadOnly = false, limit = 21, cursor = null }) {
      const values = [userId];
      const where = ['n.user_id = $1'];
      if (unreadOnly) where.push('n.read_at IS NULL');
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(n.created_at, n.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${NOTIFICATION_SELECT} ${NOTIFICATION_JOINS}
          WHERE ${where.join(' AND ')}
          ORDER BY n.created_at DESC, n.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async countUnread(userId) {
      const row = await one(
        'SELECT COUNT(*)::INTEGER AS unread FROM public.notifications WHERE user_id = $1 AND read_at IS NULL',
        [userId],
      );
      return row?.unread ?? 0;
    },

    async markRead({ userId, ids }) {
      const result = await run(
        `UPDATE public.notifications SET read_at = now(), updated_at = now()
          WHERE user_id = $1 AND id = ANY($2::UUID[]) AND read_at IS NULL`,
        [userId, ids],
      );
      return result.rowCount;
    },

    async markAllRead(userId) {
      const result = await run(
        `UPDATE public.notifications SET read_at = now(), updated_at = now()
          WHERE user_id = $1 AND read_at IS NULL`,
        [userId],
      );
      return result.rowCount;
    },

    /** Only the switches someone has actually changed; everything else is on. */
    async getPreferences(userId) {
      return many(
        'SELECT type, in_app, push FROM public.notification_preferences WHERE user_id = $1',
        [userId],
      );
    },

    async setPreference({ userId, type, inApp = null, push = null }) {
      return one(
        `INSERT INTO public.notification_preferences (user_id, type, in_app, push)
         VALUES ($1, $2, COALESCE($3, true), COALESCE($4, true))
         ON CONFLICT (user_id, type) DO UPDATE
            SET in_app = COALESCE($3, public.notification_preferences.in_app),
                push = COALESCE($4, public.notification_preferences.push),
                updated_at = now()
         RETURNING type, in_app, push`,
        [userId, type, inApp, push],
      );
    },

    /**
     * Register a device, or move it.
     *
     * The token is the key, so signing in on a phone that was signed into another
     * account *moves* the row. Keeping both would buzz the previous owner about a
     * stranger's messages.
     */
    async registerDevice({ token, userId, platform = 'android', appVersion = null, locale = null }) {
      return one(
        `INSERT INTO public.device_tokens (token, user_id, platform, app_version, locale)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (token) DO UPDATE
            SET user_id = $2,
                platform = $3,
                app_version = COALESCE($4, public.device_tokens.app_version),
                locale = COALESCE($5, public.device_tokens.locale),
                last_seen_at = now(),
                failure_count = 0,
                failed_at = NULL
         RETURNING token, user_id, platform`,
        [token, userId, platform, appVersion, locale],
      );
    },

    async removeDevice({ token, userId }) {
      const result = await run('DELETE FROM public.device_tokens WHERE token = $1 AND user_id = $2', [
        token,
        userId,
      ]);
      return result.rowCount > 0;
    },

    async listDevices(userId) {
      return many(
        `SELECT token, platform, app_version, locale, last_seen_at
           FROM public.device_tokens
          WHERE user_id = $1 AND failed_at IS NULL`,
        [userId],
      );
    },

    /**
     * Retire a token, or count a strike against it.
     *
     * `permanent` is FCM saying the app is gone from that device. Anything else might
     * be a bad five minutes at Google, so it costs one strike rather than the token.
     */
    async markDeviceFailed({ token, permanent = false }) {
      return one(
        `UPDATE public.device_tokens
            SET failure_count = failure_count + 1,
                failed_at = CASE
                  WHEN $2 THEN now()
                  WHEN failure_count + 1 >= 5 THEN now()
                  ELSE failed_at
                END
          WHERE token = $1
          RETURNING token, failure_count, failed_at`,
        [token, permanent],
      );
    },

    async clearDeviceFailures(token) {
      return one(
        `UPDATE public.device_tokens SET failure_count = 0, failed_at = NULL, last_seen_at = now()
          WHERE token = $1 RETURNING token`,
        [token],
      );
    },
  };
}

export const notificationDb = makeNotificationDb();
