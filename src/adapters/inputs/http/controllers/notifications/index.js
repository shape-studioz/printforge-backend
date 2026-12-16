/** `/v1/notifications`. */
import { ok, noContent, created, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeNotificationControllers({ useCases }) {
  return {
    list: async (httpRequest) => {
      const result = await useCases.listNotifications({
        userId: httpRequest.user.id,
        unreadOnly: httpRequest.query.unreadOnly,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    unreadCount: async (httpRequest) =>
      ok(await useCases.countUnreadNotifications({ userId: httpRequest.user.id })),

    markRead: async (httpRequest) =>
      ok(
        await useCases.markNotificationsRead({
          userId: httpRequest.user.id,
          ids: httpRequest.body.ids ?? [],
          all: Boolean(httpRequest.body.all),
        }),
      ),

    registerDevice: async (httpRequest) =>
      created(await useCases.registerDevice({ userId: httpRequest.user.id, ...httpRequest.body })),

    unregisterDevice: async (httpRequest) => {
      await useCases.unregisterDevice({
        userId: httpRequest.user.id,
        token: httpRequest.params.token,
      });
      return noContent();
    },

    getPreferences: async (httpRequest) =>
      ok(await useCases.getNotificationPreferences({ userId: httpRequest.user.id })),

    setPreference: async (httpRequest) =>
      ok(await useCases.setNotificationPreference({ userId: httpRequest.user.id, ...httpRequest.body })),
  };
}
