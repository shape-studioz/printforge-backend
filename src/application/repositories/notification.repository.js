/**
 * The notification feed, the mute switches and the device tokens.
 *
 * One port: every notification written needs the recipient's preferences read first and
 * their devices read after, and all three are the same transaction's worth of work.
 */
import { definePort } from './define-port.js';

export const NotificationRepositoryPort = definePort('NotificationRepository', [
  'create',
  'findById',
  'findGroupable',
  'mergeInto',
  'list',
  'countUnread',
  'markRead',
  'markAllRead',

  'getPreferences',
  'setPreference',

  'registerDevice',
  'removeDevice',
  'listDevices',
  'markDeviceFailed',
  'clearDeviceFailures',
]);
