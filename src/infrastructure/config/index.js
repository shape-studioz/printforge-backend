/**
 * Environment parsing. Fails loudly at boot rather than at the first request.
 *
 * Everything the process needs from the outside world is read exactly once, here,
 * and exported as a frozen object. No module anywhere else reads `process.env`.
 */
import { z } from 'zod';
import dotenv from 'dotenv';

/**
 * `.env.test` wins under NODE_ENV=test, when it exists.
 *
 * The suite truncates and rewrites rows, so it must never be one stray `DATABASE_URL`
 * away from doing that to the deployed database. Keeping the test connection in its own
 * file makes the dangerous case the one you have to set up on purpose, rather than the
 * one you get by forgetting.
 */
if (process.env.NODE_ENV === 'test') dotenv.config({ path: '.env.test', quiet: true });
dotenv.config({ quiet: true });

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const csv = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: csv,

  DATABASE_URL: z.string().min(1),
  PGSSL: bool.default(false),
  PG_POOL_MAX: z.coerce.number().int().positive().default(10),
  PG_IDLE_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(30_000),
  PG_CONNECTION_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(5_000),
  PG_STATEMENT_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(15_000),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  JWT_ISSUER: z.string().default('printforge'),
  GOOGLE_CLIENT_IDS: csv,

  GCS_PROJECT_ID: z.string().default(''),
  GCS_BUCKET: z.string().default(''),
  GCS_PUBLIC_BASE_URL: z.string().default(''),
  GCS_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  GCS_MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  GCS_MAX_VIDEO_BYTES: z.coerce.number().int().positive().default(100 * 1024 * 1024),

  MAIL_FROM: z.string().default('no-reply@printforge.app'),
  MAIL_TRANSPORT: z.enum(['console', 'smtp']).default('console'),

  FCM_PROJECT_ID: z.string().default(''),
  FCM_CREDENTIALS_FILE: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
  // No logger yet: config is what the logger is built from.
  process.stderr.write(`Invalid environment configuration:\n${lines.join('\n')}\n`);
  process.exit(1);
}

const env = parsed.data;

export const config = Object.freeze({
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  corsOrigins: env.CORS_ORIGINS,

  log: {
    level: env.LOG_LEVEL,
    pretty: env.NODE_ENV === 'development',
  },

  db: {
    url: env.DATABASE_URL,
    ssl: env.PGSSL,
    poolMax: env.PG_POOL_MAX,
    idleTimeoutMs: env.PG_IDLE_TIMEOUT_MS,
    connectionTimeoutMs: env.PG_CONNECTION_TIMEOUT_MS,
    statementTimeoutMs: env.PG_STATEMENT_TIMEOUT_MS,
  },

  auth: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTtl: env.JWT_ACCESS_TTL,
    refreshTtl: env.JWT_REFRESH_TTL,
    issuer: env.JWT_ISSUER,
    googleClientIds: env.GOOGLE_CLIENT_IDS,
  },

  storage: {
    projectId: env.GCS_PROJECT_ID,
    bucket: env.GCS_BUCKET,
    publicBaseUrl: env.GCS_PUBLIC_BASE_URL,
    signedUrlTtlSeconds: env.GCS_SIGNED_URL_TTL_SECONDS,
    maxImageBytes: env.GCS_MAX_IMAGE_BYTES,
    maxVideoBytes: env.GCS_MAX_VIDEO_BYTES,
    get enabled() {
      return Boolean(env.GCS_BUCKET);
    },
  },

  mail: {
    from: env.MAIL_FROM,
    transport: env.MAIL_TRANSPORT,
  },

  push: {
    projectId: env.FCM_PROJECT_ID,
    credentialsFile: env.FCM_CREDENTIALS_FILE,
    // Unset, the console adapter runs: development and tests push nothing and the
    // fan-out takes exactly the same path it will in production.
    get enabled() {
      return Boolean(env.FCM_PROJECT_ID);
    },
  },
});

export default config;
