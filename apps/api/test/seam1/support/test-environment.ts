import { loadAppConfig, type AppConfig } from '../../../src/platform/config/app-config.js';
import { TEST_EMAIL_EVENTS_SIGNING_KEY } from './email-events.js';
import { TEST_EMAIL_INTAKE_SIGNING_KEY } from './inbound-email.js';

/** Matches docker-compose.yml locally and the service containers in CI. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://omniva:omniva@localhost:55432/omniva_test';
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:56379/1';
export const MAILPIT_API_URL = process.env.TEST_MAILPIT_API_URL ?? 'http://localhost:58025';
const TEST_SMTP_URL = process.env.TEST_SMTP_URL ?? 'smtp://localhost:51025';
const TEST_FILE_STORAGE_URL = process.env.TEST_FILE_STORAGE_URL ?? 'http://localhost:59000';
/** A bucket of its own, so tests never touch the files of a development database. */
export const TEST_FILE_BUCKET = process.env.TEST_FILE_BUCKET ?? 'omniva-test';
const TEST_CLAMAV_PORT = process.env.TEST_CLAMAV_PORT ?? '53310';
/** local-kms, which serves AWS KMS's API, for the key service's contract tests. */
export const TEST_KMS_URL = process.env.TEST_KMS_URL ?? 'http://localhost:54599';
export const TEST_WEB_ORIGIN = 'http://localhost:3000';

/** Far more than a test run signs up, so the site-wide daily cap never stops an unrelated test. */
const SIGN_UPS_PER_DAY_FOR_TESTS = 1_000_000;

/** The worker checks for due reminders this often, so a test needn't wait a real minute. */
const TEST_REMINDER_CHECK_INTERVAL_MS = 200;

// The worker probe keeps its production timeout: a shorter one made "worker up" flaky on a
// busy machine, and a test that waits out the timeout is rare.
export function testConfig(
  overrides: Readonly<Record<string, string | undefined>> = {},
): AppConfig {
  return loadAppConfig({
    OMNIVA_ENVIRONMENT: 'test',
    DATABASE_URL: TEST_DATABASE_URL,
    REDIS_URL: TEST_REDIS_URL,
    WEB_ORIGIN: TEST_WEB_ORIGIN,
    // An https address, as in every deployed environment, so session cookies are Secure.
    API_PUBLIC_URL: 'https://api.omniva.test',
    API_PORT: '0',
    // Each test visitor reports an address of its own, as the proxy in front of the API does.
    TRUSTED_PROXY_HOPS: '1',
    // Every test signs people up on one frozen day; only the sign-up cap tests lower this.
    SITE_SIGN_UPS_PER_DAY: String(SIGN_UPS_PER_DAY_FOR_TESTS),
    SMTP_URL: TEST_SMTP_URL,
    REMINDER_CHECK_INTERVAL_MS: String(TEST_REMINDER_CHECK_INTERVAL_MS),
    AUTH_SECRET: 'seam1-test-secret-not-used-anywhere-else-0123456789',
    EMAIL_EVENTS_SIGNING_KEY: TEST_EMAIL_EVENTS_SIGNING_KEY,
    EMAIL_INTAKE_SIGNING_KEY: TEST_EMAIL_INTAKE_SIGNING_KEY,
    EMAIL_INTAKE_DOMAIN: 'inbox.omniva.local',
    FILE_STORAGE_ENDPOINT: TEST_FILE_STORAGE_URL,
    FILE_STORAGE_BUCKET: TEST_FILE_BUCKET,
    FILE_STORAGE_ACCESS_KEY_ID: 'omniva',
    FILE_STORAGE_SECRET_ACCESS_KEY: 'omniva-dev-secret',
    // A fixed master key for the local key service, which stands in for AWS KMS in tests.
    LOCAL_MASTER_KEY: Buffer.alloc(32, 'seam1').toString('base64'),
    CLAMAV_HOST: 'localhost',
    CLAMAV_PORT: TEST_CLAMAV_PORT,
    ...overrides,
  });
}
