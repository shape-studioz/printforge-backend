/** The Postgres side of `NotificationRepositoryPort`. */
import { NotificationRepositoryPort } from '../../../../application/repositories/notification.repository.js';
import { notificationDb } from '../data-access/notification.db.js';
import { delegate } from './delegate.js';

export function makePostgresNotificationRepository({ db = notificationDb } = {}) {
  return delegate(NotificationRepositoryPort, db);
}
