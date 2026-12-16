/**
 * Firebase Cloud Messaging over its HTTP v1 API.
 *
 * Deliberately not `firebase-admin`: the whole of what this service needs is an OAuth
 * token and one POST per device, and `google-auth-library` — already here for Google
 * sign-in — provides the first. A 40 MB dependency for a single endpoint is a
 * dependency that will one day fight with something else in the tree.
 *
 * Unconfigured, this reports `isConfigured() === false` and sends nothing. That is the
 * normal state in development and in tests, and the fan-out is written to expect it.
 */
import { GoogleAuth } from 'google-auth-library';
import { PushServicePort } from '../../../application/services/push.service.js';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

/** FCM's way of saying "that app is gone from that device". Retire the token. */
const PERMANENT_ERRORS = new Set(['UNREGISTERED', 'INVALID_ARGUMENT', 'SENDER_ID_MISMATCH']);

export function makeFcmPushService({ projectId = '', credentialsPath = '', logger = null, fetchImpl = fetch } = {}) {
  const log = logger?.child?.({ module: 'push' }) ?? logger ?? null;
  let authClient = null;

  function configured() {
    return Boolean(projectId);
  }

  async function accessToken() {
    if (!authClient) {
      authClient = new GoogleAuth({
        scopes: [SCOPE],
        ...(credentialsPath ? { keyFilename: credentialsPath } : {}),
      });
    }
    const client = await authClient.getClient();
    const { token } = await client.getAccessToken();
    return token;
  }

  const service = {
    isConfigured: configured,

    /**
     * Send one notification to many tokens.
     *
     * HTTP v1 has no multicast endpoint, so this is one request per token, in parallel.
     * Each result is kept apart: one dead token must not stop the other four devices
     * from buzzing, and the caller needs to know *which* one died.
     *
     * @returns {Promise<{sent: number, failures: Array<{token: string, permanent: boolean, error: string}>}>}
     */
    async sendToTokens({ tokens, title, body, data = {}, collapseKey = null }) {
      if (!configured() || !tokens?.length) return { sent: 0, failures: [] };

      let bearer;
      try {
        bearer = await accessToken();
      } catch (err) {
        // No credentials is a deployment problem, not a per-device one: nothing is
        // retired, and the next notification tries again.
        log?.error?.({ err }, 'could not get an FCM access token');
        return { sent: 0, failures: [] };
      }

      const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

      // Every value in an FCM data payload must be a string; a number here is a silent
      // 400 that looks like "push stopped working".
      const stringData = Object.fromEntries(
        Object.entries(data ?? {})
          .filter(([, v]) => v !== null && v !== undefined)
          .map(([k, v]) => [k, String(v)]),
      );

      const results = await Promise.allSettled(
        tokens.map(async (token) => {
          const response = await fetchImpl(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: {
                token,
                notification: { title, body },
                data: stringData,
                android: {
                  priority: 'high',
                  ...(collapseKey ? { collapse_key: collapseKey } : {}),
                  notification: { channel_id: 'printforge', default_sound: true },
                },
              },
            }),
          });

          if (response.ok) return { token, ok: true };

          const payload = await response.json().catch(() => ({}));
          const code = payload?.error?.details?.[0]?.errorCode ?? payload?.error?.status ?? 'UNKNOWN';
          return { token, ok: false, permanent: PERMANENT_ERRORS.has(code), error: code };
        }),
      );

      const failures = [];
      let sent = 0;
      for (const result of results) {
        if (result.status === 'rejected') continue; // a network blip: no verdict on the token
        if (result.value.ok) sent += 1;
        else failures.push(result.value);
      }

      if (failures.length) log?.debug?.({ failures: failures.length }, 'some pushes failed');
      return { sent, failures };
    },
  };

  PushServicePort.assertImplements(service);
  return service;
}

/**
 * What runs when FCM is not configured.
 *
 * Logs and reports nothing delivered, so the fan-out behaves exactly as it will in
 * production minus the buzzing — and nobody has to guard a call site with an `if`.
 */
export function makeConsolePushService({ logger = null } = {}) {
  const log = logger?.child?.({ module: 'push' }) ?? logger ?? null;
  const service = {
    isConfigured: () => false,
    async sendToTokens({ tokens = [], title, body }) {
      log?.info?.({ devices: tokens.length, title, body }, 'push (console transport)');
      return { sent: 0, failures: [] };
    },
  };
  PushServicePort.assertImplements(service);
  return service;
}
