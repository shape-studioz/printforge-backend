/**
 * The route table. One file that lists every mounted module, so "what does this API
 * expose" is answerable by reading twenty lines instead of walking a directory tree.
 */
import { Router } from 'express';
import healthRoutes from './modules/health/health.routes.js';
import configRoutes from './modules/health/config.routes.js';
import catalogRoutes from './modules/catalog/catalog.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import meRoutes from './modules/users/me.routes.js';
import userRoutes from './modules/users/users.routes.js';
import mediaRoutes from './modules/media/media.routes.js';

export function mountRoutes(app) {
  // Unversioned: the probes a platform expects at a fixed path.
  app.use('/', healthRoutes);

  const v1 = Router();
  v1.use('/', configRoutes);
  v1.use('/catalog', catalogRoutes);
  v1.use('/auth', authRoutes);
  v1.use('/me', meRoutes);
  v1.use('/users', userRoutes);
  v1.use('/media', mediaRoutes);

  // Later phases mount here, e.g.:
  // v1.use('/posts', postRoutes);
  // v1.use('/communities', communityRoutes);

  app.use('/v1', v1);
}
