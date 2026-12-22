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

  // Which object store backs media. The limits below are the product's rules and apply
  // whichever one is chosen; only the credentials differ.
  STORAGE_PROVIDER: z.enum(['neon', 'gcs', 'r2']).default('neon'),
  STORAGE_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  STORAGE_MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  STORAGE_MAX_VIDEO_BYTES: z.coerce.number().int().positive().default(100 * 1024 * 1024),
  STORAGE_PUBLIC_BASE_URL: z.string().default(''),

  // Neon Object Storage. `neon deploy` writes the AWS_* names; they are AWS-standard on
  // purpose, so any S3 client picks them up.
  NEON_BUCKET: z.string().default(''),
  AWS_ENDPOINT_URL_S3: z.string().default(''),
  AWS_REGION: z.string().default(''),
  AWS_ACCESS_KEY_ID: z.string().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().default(''),

  // Cloudflare R2. The endpoint is derived from the account id unless given outright;
  // the public base is the bucket's r2.dev subdomain or a custom domain on it.
  R2_ACCOUNT_ID: z.string().default(''),
  R2_ENDPOINT: z.string().default(''),
  R2_BUCKET: z.string().default(''),
  R2_ACCESS_KEY_ID: z.string().default(''),
  R2_SECRET_ACCESS_KEY: z.string().default(''),
  R2_PUBLIC_BASE_URL: z.string().default(''),

  GCS_PROJECT_ID: z.string().default(''),
  GCS_BUCKET: z.string().default(''),
  // Kept as fallbacks so an existing .env keeps working after the rename.
  GCS_PUBLIC_BASE_URL: z.string().default(''),
  GCS_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().optional(),
  GCS_MAX_IMAGE_BYTES: z.coerce.number().int().positive().optional(),
  GCS_MAX_VIDEO_BYTES: z.coerce.number().int().positive().optional(),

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
    provider: env.STORAGE_PROVIDER,

    // One set of limits, read by the media use cases and the entity, whichever store is
    // behind them. A file that is too big is too big for reasons about the product, not
    // about the vendor.
    signedUrlTtlSeconds: env.STORAGE_SIGNED_URL_TTL_SECONDS ?? env.GCS_SIGNED_URL_TTL_SECONDS ?? 900,
    maxImageBytes: env.STORAGE_MAX_IMAGE_BYTES ?? env.GCS_MAX_IMAGE_BYTES ?? 10 * 1024 * 1024,
    maxVideoBytes: env.STORAGE_MAX_VIDEO_BYTES ?? env.GCS_MAX_VIDEO_BYTES ?? 100 * 1024 * 1024,
    // The GCS fallbacks exist so an .env written before the rename keeps working, but
    // only while GCS is the provider: inheriting a storage.googleapis.com base while
    // serving from Neon would hand out URLs for objects that are not there.
    publicBaseUrl:
      env.STORAGE_PUBLIC_BASE_URL ||
      (env.STORAGE_PROVIDER === 'gcs' ? env.GCS_PUBLIC_BASE_URL : '') ||
      (env.STORAGE_PROVIDER === 'r2' ? env.R2_PUBLIC_BASE_URL : ''),

    neon: {
      bucket: env.NEON_BUCKET,
      endpoint: env.AWS_ENDPOINT_URL_S3,
      region: env.AWS_REGION,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },

    r2: {
      bucket: env.R2_BUCKET,
      endpoint:
        env.R2_ENDPOINT ||
        (env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : ''),
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },

    gcs: {
      projectId: env.GCS_PROJECT_ID,
      bucket: env.GCS_BUCKET,
    },

    // Configured means "the chosen provider has what it needs". Unconfigured is not an
    // error: the API boots and every endpoint that is not media works, which is what
    // local development without a cloud account needs.
    get enabled() {
      switch (env.STORAGE_PROVIDER) {
        case 'neon':
          return Boolean(env.NEON_BUCKET && env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID);
        case 'r2':
          // R2's S3 endpoint does not serve anonymous reads, so without a public base the
          // URLs handed to clients would not load: that is not a working configuration.
          return Boolean(
            env.R2_BUCKET &&
              (env.R2_ENDPOINT || env.R2_ACCOUNT_ID) &&
              env.R2_ACCESS_KEY_ID &&
              env.R2_SECRET_ACCESS_KEY &&
              (env.STORAGE_PUBLIC_BASE_URL || env.R2_PUBLIC_BASE_URL),
          );
        default:
          return Boolean(env.GCS_BUCKET);
      }
    },

    /** The bucket name of whichever provider is active, for logs and public URLs. */
    get bucket() {
      if (env.STORAGE_PROVIDER === 'neon') return env.NEON_BUCKET;
      if (env.STORAGE_PROVIDER === 'r2') return env.R2_BUCKET;
      return env.GCS_BUCKET;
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
