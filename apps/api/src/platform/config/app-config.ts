import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { checkDeployedEnvironment, type ReportIssue } from './deployed-environment-checks.js';

const DEFAULT_API_PORT = 4000;
/** How long the API waits for the worker to finish a probe job before reporting it down. */
const DEFAULT_WORKER_PROBE_TIMEOUT_MS = 3000;
const DEFAULT_MAIL_FROM_ADDRESS = 'no-reply@omniva.local';
const DEFAULT_MAIL_FROM_NAME = 'Omniva';
/** The worker checks for due reminders and passed Key dates every minute (ADR 0012). */
const DEFAULT_REMINDER_CHECK_INTERVAL_MS = 60_000;
/** Better Auth signs tokens with this secret; shorter secrets are too easy to guess. */
const MIN_AUTH_SECRET_LENGTH = 32;
const DEFAULT_CLAMAV_PORT = 3310;
/** Frankfurter's open, keyless API of published exchange rates (GLOSSARY.md, Exchange rate). */
const DEFAULT_EXCHANGE_RATES_URL = 'https://api.frankfurter.dev/v2/rates';
/** MinIO ignores the region and R2 wants `auto`; the S3 client only needs some value. */
const DEFAULT_FILE_STORAGE_REGION = 'auto';
/** AWS KMS, where a deployment uses it, holds the master key in Frankfurt (ADR 0017). */
const DEFAULT_KMS_REGION = 'eu-central-1';
/** Locally nothing stands in front of the API, so the connection's address is the client's. */
const DEFAULT_TRUSTED_PROXY_HOPS = 0;
/** Limits per internet address hold as Omniva sets them, unless an operator scales them. */
const DEFAULT_CLIENT_RATE_LIMIT_SCALE = 1;
/** The most accounts made in a day, all together: Brevo's free plan sends 300 emails a day (ADR 0023). */
const DEFAULT_SITE_SIGN_UPS_PER_DAY = 50;
/** node-postgres's own default: each process's Prisma pool and pg-boss pool may open this many. */
const DEFAULT_DATABASE_POOL_SIZE = 10;
/** Brevo's free plan sends 300 emails a day; operators are warned at 80% of what is set here. */
const DEFAULT_EMAIL_DAILY_QUOTA = 300;
/** Sentry's EU region (ADR 0017): every DSN of it ingests at a host under this one. */
const SENTRY_EU_INGEST_HOST = '.ingest.de.sentry.io';
/** Where Omniva runs: on a developer's machine, under test, or deployed (ADR 0023). */
const ENVIRONMENTS = ['local', 'test', 'staging', 'production'] as const;
export type OmnivaEnvironment = (typeof ENVIRONMENTS)[number];
/** The environments that serve other people, where the start-up checks apply. */
const DEPLOYED_ENVIRONMENTS: readonly OmnivaEnvironment[] = ['staging', 'production'];
/** The deployment that serves real users, which must report its errors. */
const PRODUCTION_ENVIRONMENT: OmnivaEnvironment = 'production';
/** Where uploaded files are kept: an S3-compatible store, or the server's own disk. */
const FILE_STORAGE_DRIVERS = ['s3', 'disk'] as const;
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
    /** Where this runs. `staging` and `production` are deployed: their start-up checks are strict. */
    OMNIVA_ENVIRONMENT: z.enum(ENVIRONMENTS).default('local'),
    /** The commit the running images were built from; the health check and Sentry report it. */
    OMNIVA_RELEASE: z.string().min(1).optional(),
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
    /**
     * The most connections each pool opens: the application's and pg-boss's, in each process. A
     * connection pooler with a small limit (Supabase's free session pooler allows 15) needs it low.
     */
    DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(DEFAULT_DATABASE_POOL_SIZE),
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
    /** Any SMTP service: Mailpit locally, Brevo's relay where deployed (ADR 0023). */
    SMTP_URL: z.url(),
    /** The address and name every email goes out from; the provider must have verified them. */
    MAIL_FROM_ADDRESS: z.email().default(DEFAULT_MAIL_FROM_ADDRESS),
    MAIL_FROM_NAME: z.string().min(1).default(DEFAULT_MAIL_FROM_NAME),
    /** Signs sessions and tokens. A deployed environment holds the checks of secret-strength.ts. */
    AUTH_SECRET: z.string().min(1),
    /**
     * The parent domain the web app and the API share, such as `omniva.app`, so the session
     * cookie reaches both subdomains. Unset locally and where one origin serves both.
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
    /**
     * The domain the provider receives forwarded email for. Unset, forwarding is off: the
     * intake webhook refuses, and the web app hides forwarding (ADR 0023).
     */
    EMAIL_INTAKE_DOMAIN: z.string().min(1).optional(),
    /** Where uploaded files live: an S3-compatible store (MinIO locally), or the server's disk. */
    FILE_STORAGE_DRIVER: z.enum(FILE_STORAGE_DRIVERS).default('s3'),
    /** For the disk driver: an absolute path, a volume shared by the API and the worker. */
    FILE_STORAGE_DIRECTORY: z.string().min(1).optional(),
    /** For the s3 driver: the endpoint, bucket and credentials. */
    FILE_STORAGE_ENDPOINT: z.url().optional(),
    FILE_STORAGE_REGION: z.string().min(1).default(DEFAULT_FILE_STORAGE_REGION),
    FILE_STORAGE_BUCKET: z.string().min(1).optional(),
    FILE_STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
    FILE_STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    /** The ClamAV daemon the worker scans uploaded files with. */
    CLAMAV_HOST: z.string().min(1),
    CLAMAV_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_CLAMAV_PORT),
    /**
     * The AWS KMS master key that protects every Workspace key (ADR 0013): its id, ARN or alias.
     * Unset, the local key service below holds the master key instead.
     */
    KMS_KEY_ID: z.string().min(1).optional(),
    KMS_REGION: z.string().min(1).default(DEFAULT_KMS_REGION),
    /**
     * The master key of the local key service, base64 of 32 bytes. A deployed environment may
     * keep it as a server secret (ADR 0013, update of 15 Dec 2026); never used where KMS_KEY_ID is set.
     */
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
    /** Which deployment reports errors; the name of the environment unless set. */
    SENTRY_ENVIRONMENT: z.string().min(1).optional(),
  })
  .superRefine((settings, context) => {
    const report = (setting: string, message: string): void => {
      context.addIssue({ code: 'custom', path: [setting], message });
    };
    checkSettings(settings, report);
  });

type Settings = z.infer<typeof EnvironmentSchema>;

/** Every start-up check that looks at more than one setting. */
function checkSettings(settings: Settings, report: ReportIssue): void {
  const isDeployed = DEPLOYED_ENVIRONMENTS.includes(settings.OMNIVA_ENVIRONMENT);
  if (isDeployed) checkDeployedEnvironment(settings, report);
  else if (settings.AUTH_SECRET.length < MIN_AUTH_SECRET_LENGTH) {
    report('AUTH_SECRET', `must be at least ${String(MIN_AUTH_SECRET_LENGTH)} characters`);
  }
  // A shared session cookie must be Secure (spec, D3): never hand out sessions over plain http.
  if (
    settings.COOKIE_DOMAIN !== undefined &&
    new URL(settings.API_PUBLIC_URL).protocol !== 'https:'
  ) {
    report('API_PUBLIC_URL', 'must be https when COOKIE_DOMAIN is set');
  }
  // Files and Sensitive fields are encrypted under a master key from one key service or the other.
  if (settings.KMS_KEY_ID === undefined && settings.LOCAL_MASTER_KEY === undefined) {
    report('LOCAL_MASTER_KEY', 'must be set when KMS_KEY_ID is not');
  }
  checkFileStorage(settings, report);
  // Production's errors and operational alerts must reach someone (spec, Operations): it does
  // not start with nowhere to report them.
  const isProduction =
    effectiveSentryEnvironment(settings) === PRODUCTION_ENVIRONMENT ||
    settings.OMNIVA_ENVIRONMENT === PRODUCTION_ENVIRONMENT;
  if (isProduction && settings.SENTRY_DSN === undefined) {
    report('SENTRY_DSN', 'must be set in production');
  }
}

/** The environment errors are reported under: its own setting, or else Omniva's environment. */
function effectiveSentryEnvironment(
  settings: Readonly<{ SENTRY_ENVIRONMENT?: string | undefined; OMNIVA_ENVIRONMENT: string }>,
): string {
  return settings.SENTRY_ENVIRONMENT ?? settings.OMNIVA_ENVIRONMENT;
}

/** The setting each driver needs; the other driver's settings are ignored. */
function checkFileStorage(settings: Settings, report: ReportIssue): void {
  if (settings.FILE_STORAGE_DRIVER === 'disk') {
    const directory = settings.FILE_STORAGE_DIRECTORY;
    if (directory === undefined) {
      report('FILE_STORAGE_DIRECTORY', 'must be set when FILE_STORAGE_DRIVER is disk');
    } else if (!isAbsolute(directory)) {
      report('FILE_STORAGE_DIRECTORY', 'must be an absolute path, such as /var/lib/omniva/files');
    }
    return;
  }
  for (const setting of OBJECT_STORAGE_SETTINGS) {
    if (settings[setting] === undefined) {
      report(setting, 'must be set when FILE_STORAGE_DRIVER is s3');
    }
  }
}

const OBJECT_STORAGE_SETTINGS = [
  'FILE_STORAGE_ENDPOINT',
  'FILE_STORAGE_BUCKET',
  'FILE_STORAGE_ACCESS_KEY_ID',
  'FILE_STORAGE_SECRET_ACCESS_KEY',
] as const;

/** Settings read once from the environment at start-up. Also the DI token for them. */
export abstract class AppConfig {
  abstract readonly environment: OmnivaEnvironment;
  abstract readonly databaseUrl: string;
  abstract readonly redisUrl: string;
  abstract readonly webOrigin: string;
  abstract readonly apiPublicUrl: string;
  abstract readonly apiPort: number;
  abstract readonly trustedProxyHops: number;
  abstract readonly clientRateLimitScale: number;
  abstract readonly siteSignUpsPerDay: number;
  abstract readonly databasePoolSize: number;
  abstract readonly emailDailyQuota: number;
  abstract readonly workerProbeTimeoutMs: number;
  abstract readonly reminderCheckIntervalMs: number;
  abstract readonly smtpUrl: string;
  abstract readonly mailFrom: MailFromConfig;
  abstract readonly authSecret: string;
  abstract readonly cookieDomain: string | undefined;
  abstract readonly emailEventsSigningKey: string | undefined;
  abstract readonly emailIntakeSigningKey: string | undefined;
  /** Where forwarded email arrives; unset means forwarding is off. */
  abstract readonly emailIntakeDomain: string | undefined;
  abstract readonly fileStorage: FileStorageConfig;
  abstract readonly keyService: KeyServiceConfig;
  abstract readonly clamav: { readonly host: string; readonly port: number };
  abstract readonly exchangeRatesUrl: string;
  /** The commit this deployment runs, where it is named; unset locally and in tests. */
  abstract readonly release: string | undefined;
  /** Where errors are reported, if anywhere beyond the log. */
  abstract readonly errorReports: SentryConfig | undefined;
}

/** The sender every email carries. */
export interface MailFromConfig {
  readonly address: string;
  readonly name: string;
}

/** Sentry's EU region, and how this deployment names itself to it. */
export interface SentryConfig {
  readonly dsn: string;
  readonly environment: string;
  readonly release: string | undefined;
}

/** Credentials and place of an S3-compatible store: MinIO locally, any S3 service elsewhere. */
export interface S3FileStorageConfig {
  readonly kind: 's3';
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

/** The server's own disk: the absolute directory files are kept in. */
export interface DiskFileStorageConfig {
  readonly kind: 'disk';
  readonly directory: string;
}

/** Where uploaded files are kept, and how the API and worker reach it. */
export type FileStorageConfig = S3FileStorageConfig | DiskFileStorageConfig;

/** Which key service holds the master key (ADR 0013), and how to reach it. */
export type KeyServiceConfig =
  | { readonly kind: 'aws-kms'; readonly keyId: string; readonly region: string }
  | { readonly kind: 'local'; readonly masterKey: Buffer };

/** The settings are wrong; the message lists each one and how to fix it. */
export class InvalidSettings extends Error {
  constructor(problems: readonly string[]) {
    super(
      `Omniva cannot start: the settings are wrong.\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    this.name = 'InvalidSettings';
  }
}

export function loadAppConfig(
  environment: Readonly<Record<string, string | undefined>>,
): AppConfig {
  const result = EnvironmentSchema.safeParse(environment);
  if (!result.success) throw new InvalidSettings(result.error.issues.map(describeIssue));
  const parsed = result.data;
  const sentryEnvironment = effectiveSentryEnvironment(parsed);
  return {
    environment: parsed.OMNIVA_ENVIRONMENT,
    databaseUrl: parsed.DATABASE_URL,
    redisUrl: parsed.REDIS_URL,
    webOrigin: parsed.WEB_ORIGIN,
    apiPublicUrl: parsed.API_PUBLIC_URL,
    apiPort: parsed.API_PORT,
    trustedProxyHops: parsed.TRUSTED_PROXY_HOPS,
    clientRateLimitScale: parsed.CLIENT_RATE_LIMIT_SCALE,
    siteSignUpsPerDay: parsed.SITE_SIGN_UPS_PER_DAY,
    databasePoolSize: parsed.DATABASE_POOL_SIZE,
    emailDailyQuota: parsed.EMAIL_DAILY_QUOTA,
    workerProbeTimeoutMs: parsed.WORKER_PROBE_TIMEOUT_MS,
    reminderCheckIntervalMs: parsed.REMINDER_CHECK_INTERVAL_MS,
    smtpUrl: parsed.SMTP_URL,
    mailFrom: { address: parsed.MAIL_FROM_ADDRESS, name: parsed.MAIL_FROM_NAME },
    authSecret: parsed.AUTH_SECRET,
    cookieDomain: parsed.COOKIE_DOMAIN,
    emailEventsSigningKey: parsed.EMAIL_EVENTS_SIGNING_KEY,
    emailIntakeSigningKey: parsed.EMAIL_INTAKE_SIGNING_KEY,
    emailIntakeDomain: parsed.EMAIL_INTAKE_DOMAIN?.toLowerCase(),
    fileStorage: fileStorageOf(parsed),
    keyService: keyServiceOf(parsed),
    clamav: { host: parsed.CLAMAV_HOST, port: parsed.CLAMAV_PORT },
    exchangeRatesUrl: parsed.EXCHANGE_RATES_URL,
    release: parsed.OMNIVA_RELEASE,
    errorReports:
      parsed.SENTRY_DSN === undefined
        ? undefined
        : {
            dsn: parsed.SENTRY_DSN,
            environment: sentryEnvironment,
            release: parsed.OMNIVA_RELEASE,
          },
  };
}

/** One line of the start-up error: the setting, and what is wrong with it. */
function describeIssue({ path, message }: z.core.$ZodIssue): string {
  const setting = path.join('.') || 'settings';
  const isMissing = message.includes('received undefined');
  return `${setting}: ${isMissing ? 'is required but not set' : message}`;
}

function fileStorageOf(settings: Settings): FileStorageConfig {
  if (settings.FILE_STORAGE_DRIVER === 'disk') {
    return { kind: 'disk', directory: required(settings.FILE_STORAGE_DIRECTORY) };
  }
  return {
    kind: 's3',
    endpoint: required(settings.FILE_STORAGE_ENDPOINT),
    region: settings.FILE_STORAGE_REGION,
    bucket: required(settings.FILE_STORAGE_BUCKET),
    accessKeyId: required(settings.FILE_STORAGE_ACCESS_KEY_ID),
    secretAccessKey: required(settings.FILE_STORAGE_SECRET_ACCESS_KEY),
  };
}

function keyServiceOf({ KMS_KEY_ID, KMS_REGION, LOCAL_MASTER_KEY }: Settings): KeyServiceConfig {
  if (KMS_KEY_ID !== undefined) return { kind: 'aws-kms', keyId: KMS_KEY_ID, region: KMS_REGION };
  return { kind: 'local', masterKey: Buffer.from(required(LOCAL_MASTER_KEY), 'base64') };
}

/** A setting the checks above have already made sure is set. */
function required(value: string | undefined): string {
  if (value === undefined) throw new Error('A setting the start-up checks require was not set.');
  return value;
}
