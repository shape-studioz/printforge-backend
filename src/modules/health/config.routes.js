/**
 * What the app should know before it does anything else: whether it is too old to talk
 * to this API, and which limits apply to uploads. Having this server-side is what lets a
 * breaking change ship without bricking installed clients.
 */
import { Router } from 'express';
import config from '../../config/index.js';

const router = Router();

router.get('/config', (req, res) => {
  res.json({
    data: {
      apiVersion: 'v1',
      minSupportedAppVersion: 1,
      recommendedAppVersion: 1,
      features: {
        googleSignIn: config.auth.googleClientIds.length > 0,
        mediaUploads: config.storage.enabled,
        messaging: true,
        printRequests: true,
        communities: true,
      },
      upload: {
        maxImageBytes: config.storage.maxImageBytes,
        maxVideoBytes: config.storage.maxVideoBytes,
        maxMediaPerPost: 6,
        allowedImageTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
        allowedVideoTypes: ['video/mp4'],
      },
      paging: { defaultLimit: 20, maxLimit: 50 },
    },
  });
});

export default router;
