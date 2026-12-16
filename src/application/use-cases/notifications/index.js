/** The notifications group's composition root. */
import { makeNotify } from './notify.js';
import { makeListNotifications } from './list-notifications.js';
import { makeMarkNotificationsRead } from './mark-notifications-read.js';
import { makeCountUnreadNotifications } from './count-unread-notifications.js';
import { makeRegisterDevice, makeUnregisterDevice } from './register-device.js';
import {
  makeGetNotificationPreferences,
  makeSetNotificationPreference,
} from './notification-preferences.js';

export function makeNotificationUseCases({ notificationRepository, realtime, push, clock, logger }) {
  return {
    notify: makeNotify({ notificationRepository, realtime, push, logger }),
    listNotifications: makeListNotifications({ notificationRepository, clock }),
    markNotificationsRead: makeMarkNotificationsRead({ notificationRepository }),
    countUnreadNotifications: makeCountUnreadNotifications({ notificationRepository }),
    registerDevice: makeRegisterDevice({ notificationRepository }),
    unregisterDevice: makeUnregisterDevice({ notificationRepository }),
    getNotificationPreferences: makeGetNotificationPreferences({ notificationRepository }),
    setNotificationPreference: makeSetNotificationPreference({ notificationRepository }),
  };
}
