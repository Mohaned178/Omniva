import { z } from 'zod';

const DEFAULT_API_PORT = 4000;
/** How long the API waits for the worker to finish a probe job before reporting it down. */
const DEFAULT_WORKER_PROBE_TIMEOUT_MS = 3000;
const DEFAULT_MAIL_FROM = 'Omniva <no-reply@omniva.local>';
/** The worker checks for due reminders and passed Key dates every minute (ADR 0012). */
const DEFAULT_REMINDER_CHECK_INTERVAL_MS = 60_000;
/** Better Auth signs tokens with this secret; shorter secrets are too easy to guess. */
const MIN_AUTH_SECRET_LENGTH = 32;
const DEFAULT_CLAMAV_PORT = 3310;
/** Where forwarded email arrives: every forwarding address is a random name at this domain. */
const DEFAULT_EMAIL_INTAKE_DOMAIN = 'inbox.omniva.local';
/** Frankfurter's open, keyless API of published exchange rates (GLOSSARY.md, Exchange rate). */
const DEFAULT_EXCHANGE_RATES_URL = 'https://api.frankfurter.dev/v2/rates';
/** MinIO ignores the region and R2 wants `auto`; the S3 client only needs some value. */
const DEFAULT_FILE_STORAGE_REGION = 'auto';
/** AWS KMS holds the master key in Frankfurt (ADR 0017). */
const DEFAULT_KMS_REGION = 'eu-central-1';
/** Locally nothing stands in front of the API, so the connection's address is the client's. */
const DEFAULT_TRUSTED_PROXY_HOPS = 0;
/** Limits per internet address hold as Omniva sets them, unless an operator scales them. */
const DEFAULT_CLIENT_RATE_LIMIT_SCALE = 1;
/** The most accounts made in a day, all together: Brevo's free plan sends 300 emails a day (ADR 0023). */
const DEFAULT_SITE_SIGN_UPS_PER_DAY = 50;
/** Brevo's free plan sends 300 emails a day; operators are warned at 80% of what is set here. */
const DEFAULT_EMAIL_DAILY_QUOTA = 300;
/** Sentry's EU region (ADR 0017): every DSN of it ingests at a host under this one. */
const SENTRY_EU_INGEST_HOST = '.ingest.de.sentry.io';
/** The deployment that serves real users, which must report its errors. */
const PRODUCTION_ENVIRONMENT = 'production';
/** Where errors are reported from when no deployment is named. */
const DEFAULT_SENTRY_ENVIRONMENT = 'local';
/** A DSN of Sentry's EU region, the only region Omniva reports to (ADR 0017). */
export const SentryDsnSchema = z
  .url()
  .refine((dsn) => new URL(dsn).hostname.endsWith(SENTRY_EU_INGEST_HOST), {
    error: 'must be a DSN of Sentry’s EU region',
  });
/** A master key for AES-256: 32 bytes. */
const MASTER_KEY_BYTES = 32;

const EnvironmentSchema = z
  .object({
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    WEB_ORIGIN: z.url(),
    /** The address browsers reach the API at. Session cookies are Secure when it is https. */
    API_PUBLIC_URL: z.url(),
    API_PORT: z.coerce.number().int().min(0).max(65_535).default(DEFAULT_API_PORT),
    /**
     * How many proxies in front of the API add the client's address to X-Forwarded-For. Rate
     * limits per client read it (spec, D3); trusting more hops than there are would let a
     * client choose its own address.
     */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).default(DEFAULT_TRUSTED_PROXY_HOPS),
    /**
     * Multiplies the limits on sign-in, sign-up and reset requests from one internet address,
     * for a place where many people share one, such as browser tests on one machine. The
     * lockout of one account after wrong passwords never scales.
     */
    CLIENT_RATE_LIMIT_SCALE: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_CLIENT_RATE_LIMIT_SCALE),
    /**
     * The most accounts that can be made in one day, from every address together. It keeps a
     * flood of sign-ups from using up the day's email quota, which sends each one a verification
     * link (ADR 0023). It never scales: the browser tests raise it instead.
     */
    SITE_SIGN_UPS_PER_DAY: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_SITE_SIGN_UPS_PER_DAY),
    /** The emails the mail provider lets Omniva send in a day; the operators hear of 80% of it. */
    EMAIL_DAILY_QUOTA: z.coerce.number().int().positive().default(DEFAULT_EMAIL_DAILY_QUOTA),
    WORKER_PROBE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_WORKER_PROBE_TIMEOUT_MS),
    /** How often the worker checks for due reminders and passed Key dates; tests shorten it. */
    REMINDER_CHECK_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(DEFAULT_REMINDER_CHECK_INTERVAL_MS),
    SMTP_URL: z.url(),
    MAIL_FROM: z.string().min(1).default(DEFAULT_MAIL_FROM),
    AUTH_SECRET: z.string().min(MIN_AUTH_SECRET_LENGTH),
    /**
     * The parent domain the web app and the API share, such as `omniva.app`, so the session
     * cookie reaches both subdomains. Unset locally, where both run on localhost.
     */
    COOKIE_DOMAIN: z.string().min(1).optional(),
    /**
     * The mail provider signs each email event it posts with this key (Mailgun's webhook
     * signing key). Unset, the email-events webhook refuses every event.
     */
    EMAIL_EVENTS_SIGNING_KEY: z.string().min(1).optional(),
    /**
     * The mail provider signs each forwarded email it posts to the intake webhook with this key
     * (Mailgun's webhook signing key). Unset, the intake webhook refuses every email.
     */
    EMAIL_INTAKE_SIGNING_KEY: z.string().min(1).optional(),
    /** The domain the provider receives forwarded email for; required wherever sessions are shared. */
    EMAIL_INTAKE_DOMAIN: z.string().min(1).optional(),
    /** The S3-compatible object storage uploaded files live in: MinIO locally, R2 in production. */
    FILE_STORAGE_ENDPOINT: z.url(),
    FILE_STORAGE_REGION: z.string().min(1).default(DEFAULT_FILE_STORAGE_REGION),
    FILE_STORAGE_BUCKET: z.string().min(1),
    FILE_STORAGE_ACCESS_KEY_ID: z.string().min(1),
    FILE_STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
    /** The ClamAV daemon the worker scans uploaded files with. */
    CLAMAV_HOST: z.string().min(1),
    CLAMAV_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_CLAMAV_PORT),
    /**
     * The AWS KMS master key that protects every Workspace key (ADR 0013): its id, ARN or alias.
     * Unset, the local fake below holds the master key instead.
     */
    KMS_KEY_ID: z.string().min(1).optional(),
    KMS_REGION: z.string().min(1).default(DEFAULT_KMS_REGION),
    /** The development and test master key, base64; never used where KMS_KEY_ID is set. */
    LOCAL_MASTER_KEY: z
      .base64()
      .refine((value) => Buffer.from(value, 'base64').length === MASTER_KEY_BYTES, {
        error: `must be ${String(MASTER_KEY_BYTES)} bytes`,
      })
      .optional(),
    /** Where the worker fetches published exchange rates from; the rates are not personal data. */
    EXCHANGE_RATES_URL: z.url().default(DEFAULT_EXCHANGE_RATES_URL),
    /**
     * Where errors and operational alerts are reported: a DSN of Sentry's EU region, so reports
     * stay in the EU (ADR 0017). Unset, they are only logged.
     */
    SENTRY_DSN: SentryDsnSchema.optional(),
    /** Which deployment reports errors, such as `staging` or `production`. */
    SENTRY_ENVIRONMENT: z.string().min(1).default(DEFAULT_SENTRY_ENVIRONMENT),
    /** The commit a Render deployment runs, which Render sets itself. */
    RENDER_GIT_COMMIT: z.string().min(1).optional(),
  })
  // A deployment shares the session cookie across subdomains, and that cookie must be Secure
  // (spec, D3): refuse to start rather than hand out sessions over plain http.
  .refine(
    ({ COOKIE_DOMAIN, API_PUBLIC_URL }) =>
      COOKIE_DOMAIN === undefined || new URL(API_PUBLIC_URL).protocol === 'https:',
    { path: ['API_PUBLIC_URL'], error: 'must be https when COOKIE_DOMAIN is set' },
  )
  // Files and Sensitive fields are encrypted under a master key from one key service or the other.
  .refine(
    ({ KMS_KEY_ID, LOCAL_MASTER_KEY }) =>
      KMS_KEY_ID !== undefined || LOCAL_MASTER_KEY !== undefined,
    {
      path: ['LOCAL_MASTER_KEY'],
      error: 'must be set when KMS_KEY_ID is not',
    },
  )
  // A deployment keeps its master key in the managed key service, never in its environment
  // (ADR 0013).
  .refine(
    ({ COOKIE_DOMAIN, KMS_KEY_ID }) => COOKIE_DOMAIN === undefined || KMS_KEY_ID !== undefined,
    {
      path: ['KMS_KEY_ID'],
      error: 'must be set when COOKIE_DOMAIN is set',
    },
  )
  // Forwarding addresses are made at this domain; the local default would hand out addresses
  // no mail provider delivers.
  .refine(
    ({ COOKIE_DOMAIN, EMAIL_INTAKE_DOMAIN }) =>
      COOKIE_DOMAIN === undefined || EMAIL_INTAKE_DOMAIN !== undefined,
    {
      path: ['EMAIL_INTAKE_DOMAIN'],
      error: 'must be set when COOKIE_DOMAIN is set',
    },
  )
  // Production's errors and operational alerts must reach someone (spec, Operations): it does
  // not start with nowhere to report them.
  .refine(
    ({ SENTRY_ENVIRONMENT, SENTRY_DSN }) =>
      SENTRY_ENVIRONMENT !== PRODUCTION_ENVIRONMENT || SENTRY_DSN !== undefined,
    {
      path: ['SENTRY_DSN'],
      error: 'must be set in production',
    },
  );

/** Settings read once from the environment at start-up. Also the DI token for them. */
export abstract class AppConfig {
  abstract readonly databaseUrl: string;
  abstract readonly redisUrl: string;
  abstract readonly webOrigin: string;
  abstract readonly apiPublicUrl: string;
  abstract readonly apiPort: number;
  abstract readonly trustedProxyHops: number;
  abstract readonly clientRateLimitScale: number;
  abstract readonly siteSignUpsPerDay: number;
  abstract readonly emailDailyQuota: number;
  abstract readonly workerProbeTimeoutMs: number;
  abstract readonly reminderCheckIntervalMs: number;
  abstract readonly smtpUrl: string;
  abstract readonly mailFrom: string;
  abstract readonly authSecret: string;
  abstract readonly cookieDomain: string | undefined;
  abstract readonly emailEventsSigningKey: string | undefined;
  abstract readonly emailIntakeSigningKey: string | undefined;
  abstract readonly emailIntakeDomain: string;
  abstract readonly fileStorage: FileStorageConfig;
  abstract readonly keyService: KeyServiceConfig;
  abstract readonly clamav: { readonly host: string; readonly port: number };
  abstract readonly exchangeRatesUrl: string;
  /** The commit this deployment runs, where it is named; unset locally and in tests. */
  abstract readonly release: string | undefined;
  /** Where errors are reported, if anywhere beyond the log. */
  abstract readonly errorReports: SentryConfig | undefined;
}

/** Sentry's EU region, and how this deployment names itself to it. */
export interface SentryConfig {
  readonly dsn: string;
  readonly environment: string;
  readonly release: string | undefined;
}

/** Where uploaded files are kept, and the credentials the API and worker reach it with. */
export interface FileStorageConfig {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

/** Which key service holds the master key (ADR 0013), and how to reach it. */
export type KeyServiceConfig =
  | { readonly kind: 'aws-kms'; readonly keyId: string; readonly region: string }
  | { readonly kind: 'local'; readonly masterKey: Buffer };

export function loadAppConfig(
  environment: Readonly<Record<string, string | undefined>>,
): AppConfig {
  const parsed = EnvironmentSchema.parse(environment);
  return {
    databaseUrl: parsed.DATABASE_URL,
    redisUrl: parsed.REDIS_URL,
    webOrigin: parsed.WEB_ORIGIN,
    apiPublicUrl: parsed.API_PUBLIC_URL,
    apiPort: parsed.API_PORT,
    trustedProxyHops: parsed.TRUSTED_PROXY_HOPS,
    clientRateLimitScale: parsed.CLIENT_RATE_LIMIT_SCALE,
    siteSignUpsPerDay: parsed.SITE_SIGN_UPS_PER_DAY,
    emailDailyQuota: parsed.EMAIL_DAILY_QUOTA,
    workerProbeTimeoutMs: parsed.WORKER_PROBE_TIMEOUT_MS,
    reminderCheckIntervalMs: parsed.REMINDER_CHECK_INTERVAL_MS,
    smtpUrl: parsed.SMTP_URL,
    mailFrom: parsed.MAIL_FROM,
    authSecret: parsed.AUTH_SECRET,
    cookieDomain: parsed.COOKIE_DOMAIN,
    emailEventsSigningKey: parsed.EMAIL_EVENTS_SIGNING_KEY,
    emailIntakeSigningKey: parsed.EMAIL_INTAKE_SIGNING_KEY,
    emailIntakeDomain: (parsed.EMAIL_INTAKE_DOMAIN ?? DEFAULT_EMAIL_INTAKE_DOMAIN).toLowerCase(),
    fileStorage: {
      endpoint: parsed.FILE_STORAGE_ENDPOINT,
      region: parsed.FILE_STORAGE_REGION,
      bucket: parsed.FILE_STORAGE_BUCKET,
      accessKeyId: parsed.FILE_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: parsed.FILE_STORAGE_SECRET_ACCESS_KEY,
    },
    keyService: keyServiceOf(parsed),
    clamav: { host: parsed.CLAMAV_HOST, port: parsed.CLAMAV_PORT },
    exchangeRatesUrl: parsed.EXCHANGE_RATES_URL,
    release: parsed.RENDER_GIT_COMMIT,
    errorReports:
      parsed.SENTRY_DSN === undefined
        ? undefined
        : {
            dsn: parsed.SENTRY_DSN,
            environment: parsed.SENTRY_ENVIRONMENT,
            release: parsed.RENDER_GIT_COMMIT,
          },
  };
}

function keyServiceOf({
  KMS_KEY_ID,
  KMS_REGION,
  LOCAL_MASTER_KEY,
}: z.infer<typeof EnvironmentSchema>): KeyServiceConfig {
  if (KMS_KEY_ID !== undefined) return { kind: 'aws-kms', keyId: KMS_KEY_ID, region: KMS_REGION };
  if (LOCAL_MASTER_KEY === undefined) throw new Error('LOCAL_MASTER_KEY must be set.');
  return { kind: 'local', masterKey: Buffer.from(LOCAL_MASTER_KEY, 'base64') };
}
