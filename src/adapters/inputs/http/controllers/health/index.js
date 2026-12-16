/**
 * Liveness, readiness, and the one call the app makes before anything else.
 *
 * `/health` answers without touching anything — it says "the process is up", which is
 * what a load balancer needs to decide whether to kill the container. `/health/ready`
 * checks the dependencies, which is what a deploy needs before it sends traffic.
 * Keeping them apart stops a slow database from triggering a restart loop.
 *
 * `/v1/config` is how a breaking change ships without bricking installed clients: the
 * app learns its limits and its minimum version from the server instead of hard-coding
 * them into a release that can never be recalled.
 */
import { MAX_MEDIA_PER_POST } from '../../../../../domain/entities/media-asset.entity.js';
import { IMAGE_TYPES, VIDEO_TYPES } from '../../../../../domain/constants/media.js';

export function makeHealthControllers({ checkDatabase, config }) {
  const startedAt = Date.now();

  return {
    live: async () => ({
      statusCode: 200,
      body: { status: 'ok', uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) },
    }),

    ready: async () => {
      const checks = {};

      const dbStart = Date.now();
      try {
        await checkDatabase();
        checks.database = { status: 'ok', latencyMs: Date.now() - dbStart };
      } catch (err) {
        checks.database = { status: 'down', error: err.message };
      }

      checks.storage = config.storage.enabled
        ? { status: 'configured', bucket: config.storage.bucket }
        : { status: 'not-configured' };

      const healthy = checks.database.status === 'ok';
      return {
        statusCode: healthy ? 200 : 503,
        body: { status: healthy ? 'ready' : 'degraded', checks },
      };
    },

    config: async () => ({
      statusCode: 200,
      body: {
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
            maxMediaPerPost: MAX_MEDIA_PER_POST,
            allowedImageTypes: [...IMAGE_TYPES],
            allowedVideoTypes: [...VIDEO_TYPES],
          },
          paging: { defaultLimit: 20, maxLimit: 50 },
        },
      },
    }),
  };
}
