import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../src/platform/config/app-config.js';

const EXAMPLE_ENVIRONMENT_FILE = fileURLToPath(
  new URL('../../../../.env.example', import.meta.url),
);
const EU_TEST_DSN = 'https://publickey@o1.ingest.de.sentry.io/1';

type Settings = Record<string, string | undefined>;

/** The settings of the repository's own `.env.example`, as a developer copies them. */
function exampleSettings(): Settings {
  const settings: Settings = {};
  for (const line of readFileSync(EXAMPLE_ENVIRONMENT_FILE, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (match?.[1] !== undefined) settings[match[1]] = match[2];
  }
  return settings;
}

/** A production server set up as the runbook says, one setting at a time overridable. */
function productionSettings(overrides: Settings = {}): Settings {
  return {
    OMNIVA_ENVIRONMENT: 'production',
    DATABASE_URL: 'postgresql://omniva:a-long-password@postgres:5432/omniva',
    REDIS_URL: 'redis://valkey:6379',
    WEB_ORIGIN: 'https://omniva.example.org',
    API_PUBLIC_URL: 'https://omniva.example.org',
    TRUSTED_PROXY_HOPS: '1',
    SMTP_URL: 'smtp://login:key@smtp-relay.brevo.com:587',
    AUTH_SECRET: randomBytes(48).toString('base64'),
    LOCAL_MASTER_KEY: randomBytes(32).toString('base64'),
    FILE_STORAGE_DRIVER: 'disk',
    FILE_STORAGE_DIRECTORY: '/var/lib/omniva/files',
    CLAMAV_HOST: 'clamav',
    SENTRY_DSN: EU_TEST_DSN,
    ...overrides,
  };
}

/** Where the settings are not those of a deployed environment, the checks below do not apply. */
function withoutSettings(settings: Settings, ...names: readonly string[]): Settings {
  return Object.fromEntries(Object.entries(settings).filter(([name]) => !names.includes(name)));
}

describe('a deployed environment starting up', () => {
  it('starts when every setting is set as the runbook says', () => {
    const config = loadAppConfig(productionSettings());

    expect(config.environment).toBe('production');
    expect(config.keyService.kind).toBe('local');
  });

  it('treats staging as deployed too', () => {
    const settings = productionSettings({ OMNIVA_ENVIRONMENT: 'staging', SENTRY_DSN: undefined });

    expect(() => loadAppConfig({ ...settings, AUTH_SECRET: 'too short' })).toThrow(/AUTH_SECRET/);
  });

  it('refuses the AUTH_SECRET of .env.example, and says how to make a good one', () => {
    const example = exampleSettings();

    expect(() => loadAppConfig(productionSettings({ AUTH_SECRET: example.AUTH_SECRET }))).toThrow(
      /AUTH_SECRET.*openssl rand -base64 48/s,
    );
  });

  it.each([
    ['one that is too short', 'aB3$xY9!qW'],
    ['one that repeats a few characters', 'ab'.repeat(40)],
    ['a placeholder', 'please-change-me-before-you-deploy-this-0123456789'],
  ])('refuses an AUTH_SECRET that is %s', (_name, secret) => {
    expect(() => loadAppConfig(productionSettings({ AUTH_SECRET: secret }))).toThrow(/AUTH_SECRET/);
  });

  it('refuses the LOCAL_MASTER_KEY of .env.example, and says how to make a good one', () => {
    const example = exampleSettings();

    expect(() =>
      loadAppConfig(productionSettings({ LOCAL_MASTER_KEY: example.LOCAL_MASTER_KEY })),
    ).toThrow(/LOCAL_MASTER_KEY.*openssl rand -base64 32/s);
  });

  it('refuses a LOCAL_MASTER_KEY of one repeated byte', () => {
    const settings = productionSettings({
      LOCAL_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
    });

    expect(() => loadAppConfig(settings)).toThrow(/LOCAL_MASTER_KEY/);
  });

  it('refuses to start with no master key at all', () => {
    const settings = withoutSettings(productionSettings(), 'LOCAL_MASTER_KEY');

    expect(() => loadAppConfig(settings)).toThrow(/LOCAL_MASTER_KEY/);
  });

  it('keeps its master key in AWS KMS instead, when KMS_KEY_ID is set', () => {
    const settings = withoutSettings(productionSettings(), 'LOCAL_MASTER_KEY');

    const config = loadAppConfig({ ...settings, KMS_KEY_ID: 'alias/omniva' });

    expect(config.keyService.kind).toBe('aws-kms');
  });

  it.each(['WEB_ORIGIN', 'API_PUBLIC_URL'])('refuses an %s that is not https', (name) => {
    expect(() =>
      loadAppConfig(productionSettings({ [name]: 'http://omniva.example.org' })),
    ).toThrow(new RegExp(name));
  });

  it('refuses to start without WEB_ORIGIN', () => {
    expect(() => loadAppConfig(withoutSettings(productionSettings(), 'WEB_ORIGIN'))).toThrow(
      /WEB_ORIGIN/,
    );
  });

  it.each([
    ['unset', undefined],
    ['0', '0'],
  ])(
    'refuses TRUSTED_PROXY_HOPS %s, as every client would then look like the proxy',
    (_name, hops) => {
      expect(() => loadAppConfig(productionSettings({ TRUSTED_PROXY_HOPS: hops }))).toThrow(
        /TRUSTED_PROXY_HOPS.*Caddy/s,
      );
    },
  );

  it('names every setting that is wrong at once, so one start-up shows the whole list', () => {
    const settings = productionSettings({
      AUTH_SECRET: 'short',
      WEB_ORIGIN: 'http://omniva.example.org',
      TRUSTED_PROXY_HOPS: '0',
    });

    expect(() => loadAppConfig(settings)).toThrow(
      /AUTH_SECRET[\s\S]*WEB_ORIGIN[\s\S]*TRUSTED_PROXY_HOPS|WEB_ORIGIN[\s\S]*AUTH_SECRET/,
    );
  });

  it('never prints a secret it refused', () => {
    const secret = 'a-weak-placeholder-secret-value-that-must-not-leak';

    const attempt = () => loadAppConfig(productionSettings({ AUTH_SECRET: secret }));

    expect(attempt).toThrow(/AUTH_SECRET/);
    expect(attempt).not.toThrow(secret);
  });

  it('does not need forwarding email set up', () => {
    const config = loadAppConfig(withoutSettings(productionSettings(), 'EMAIL_INTAKE_DOMAIN'));

    expect(config.emailIntakeDomain).toBeUndefined();
  });

  it('does not take COOKIE_DOMAIN as a sign that it is deployed', () => {
    const example = exampleSettings();

    const config = loadAppConfig({
      ...example,
      COOKIE_DOMAIN: 'omniva.test',
      API_PUBLIC_URL: 'https://api.omniva.test',
    });

    expect(config.environment).toBe('local');
  });
});

describe('a local environment starting up', () => {
  it('starts with the settings of .env.example', () => {
    const config = loadAppConfig(exampleSettings());

    expect(config.environment).toBe('local');
    expect(config.fileStorage.kind).toBe('s3');
    expect(config.keyService.kind).toBe('local');
  });

  it('still refuses to share its session cookie over plain http', () => {
    const settings = { ...exampleSettings(), COOKIE_DOMAIN: 'omniva.test' };

    expect(() => loadAppConfig(settings)).toThrow(/API_PUBLIC_URL/);
  });
});

describe('production starting up without anywhere to report errors', () => {
  it('refuses to start without SENTRY_DSN', () => {
    expect(() => loadAppConfig(withoutSettings(productionSettings(), 'SENTRY_DSN'))).toThrow(
      /SENTRY_DSN/,
    );
  });

  it('reports to Sentry under the name of its environment, and the release it runs', () => {
    const config = loadAppConfig(productionSettings({ OMNIVA_RELEASE: 'abc123' }));

    expect(config.errorReports).toEqual({
      dsn: EU_TEST_DSN,
      environment: 'production',
      release: 'abc123',
    });
    expect(config.release).toBe('abc123');
  });

  it('lets staging run without a DSN', () => {
    const config = loadAppConfig(
      withoutSettings(productionSettings({ OMNIVA_ENVIRONMENT: 'staging' }), 'SENTRY_DSN'),
    );

    expect(config.errorReports).toBeUndefined();
  });
});

describe('file storage settings', () => {
  it('keeps files on the server’s disk, in the directory named, with no object storage set', () => {
    const config = loadAppConfig(productionSettings());

    expect(config.fileStorage).toEqual({ kind: 'disk', directory: '/var/lib/omniva/files' });
  });

  it('keeps files in object storage unless told otherwise', () => {
    const config = loadAppConfig(exampleSettings());

    expect(config.fileStorage).toMatchObject({ kind: 's3', bucket: 'omniva-files' });
  });

  it('refuses disk storage with no directory', () => {
    const settings = withoutSettings(productionSettings(), 'FILE_STORAGE_DIRECTORY');

    expect(() => loadAppConfig(settings)).toThrow(/FILE_STORAGE_DIRECTORY/);
  });

  it('refuses a directory that is not an absolute path', () => {
    const settings = productionSettings({ FILE_STORAGE_DIRECTORY: 'files/here' });

    expect(() => loadAppConfig(settings)).toThrow(/FILE_STORAGE_DIRECTORY.*absolute/s);
  });

  it.each([
    'FILE_STORAGE_ENDPOINT',
    'FILE_STORAGE_BUCKET',
    'FILE_STORAGE_ACCESS_KEY_ID',
    'FILE_STORAGE_SECRET_ACCESS_KEY',
  ])('refuses object storage with no %s', (name) => {
    expect(() => loadAppConfig(withoutSettings(exampleSettings(), name))).toThrow(new RegExp(name));
  });
});

describe('the address Omniva sends email from', () => {
  it('is set by an address and a name', () => {
    const config = loadAppConfig({
      ...exampleSettings(),
      MAIL_FROM_ADDRESS: 'hello@mail.example.org',
      MAIL_FROM_NAME: 'Omniva Reminders',
    });

    expect(config.mailFrom).toEqual({
      address: 'hello@mail.example.org',
      name: 'Omniva Reminders',
    });
  });

  it('is Omniva at a local address where none is set', () => {
    const config = loadAppConfig(exampleSettings());

    expect(config.mailFrom).toEqual({ address: 'no-reply@omniva.local', name: 'Omniva' });
  });

  it('must be an email address', () => {
    const settings = { ...exampleSettings(), MAIL_FROM_ADDRESS: 'not an address' };

    expect(() => loadAppConfig(settings)).toThrow(/MAIL_FROM_ADDRESS/);
  });
});

describe('forwarding email', () => {
  it('is off where EMAIL_INTAKE_DOMAIN is not set', () => {
    const config = loadAppConfig(withoutSettings(exampleSettings(), 'EMAIL_INTAKE_DOMAIN'));

    expect(config.emailIntakeDomain).toBeUndefined();
  });

  it('receives at the domain named, in lower case', () => {
    const config = loadAppConfig({
      ...exampleSettings(),
      EMAIL_INTAKE_DOMAIN: 'Inbox.Example.org',
    });

    expect(config.emailIntakeDomain).toBe('inbox.example.org');
  });
});
