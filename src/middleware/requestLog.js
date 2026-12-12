/**
 * One structured line per request, at a level that matches the outcome: 5xx is an
 * error, 4xx a warning, everything else info. Health checks are logged at debug so a
 * load balancer polling every second does not bury real traffic.
 */
import pinoHttp from 'pino-http';
import logger from '../shared/logger/index.js';

export const requestLog = pinoHttp({
  logger,
  genReqId: (req) => req.id,
  quietReqLogger: true,
  autoLogging: {
    ignore: (req) => req.url === '/health',
  },
  customLogLevel(req, res, err) {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    if (req.url?.startsWith('/health')) return 'debug';
    return 'info';
  },
  customSuccessMessage(req, res) {
    return `${req.method} ${req.url} → ${res.statusCode}`;
  },
  customErrorMessage(req, res, err) {
    return `${req.method} ${req.url} → ${res.statusCode} ${err?.message ?? ''}`.trim();
  },
  serializers: {
    req(req) {
      return {
        method: req.method,
        url: req.url,
        userId: req.raw?.user?.id ?? undefined,
        ip: req.raw?.ip,
        userAgent: req.headers['user-agent'],
        appVersion: req.headers['x-app-version'],
      };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
});
