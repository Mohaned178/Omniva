import { randomUUID } from 'node:crypto';
import { createTransport } from '@sentry/core';
import { afterEach, describe, expect, it } from 'vitest';
import { LoggedOperationalAlerts } from '../../src/platform/alerts/logged-operational-alerts.js';
import { OmnivaLogger } from '../../src/platform/logging/omniva-logger.js';
import { SentryErrorReports } from '../../src/platform/logging/sentry-error-reports.js';
import {
  FAILURE_PROBE_CONTENT,
  FAILURE_PROBE_PATH,
  FailureProbeModule,
  RECORD_CONTENT,
  WorkerFailureProbeModule,
} from './support/failure-probe.module.js';
import { PDF_BYTES, uploadedFile } from './support/files.js';
import { signedInboundEmail } from './support/inbound-email.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { RecordingLogger } from './support/recording-logger.js';
import { ScriptedEmailSender } from './support/scripted-email-sender.js';
import { testConfig } from './support/test-environment.js';
import { currentSessionOf, PASSWORD, signedInUser } from './support/users.js';

/** A word only users write here, in titles, captures, emails and addresses. */
const MARKER = 'xylophone';
/** Sentry's EU region, where Omniva's error reports go (ADR 0017). */
const EU_TEST_DSN = 'https://public@o1.ingest.de.sentry.io/1';

/** An OmnivaLogger that reports errors as in production, without printing to the test's output. */
class QuietOmnivaLogger extends OmnivaLogger {
  protected override printMessages(): void {
    // The test reads the error reports, not the console.
  }
}

/**
 * Logs never contain user content, and error reports reach Sentry scrubbed of it (spec, D6;
 * CODING_STANDARDS §7).
 */
describe('logs and error reports', () => {
  let omniva: OmnivaHarness | undefined;

  afterEach(async () => {
    await omniva?.stop();
    omniva = undefined;
  });

  /** A user who writes the marker everywhere, and some of what Omniva does then goes wrong. */
  async function aDayOfUseWithFaults(harness: OmnivaHarness, email: ScriptedEmailSender) {
    const user = await signedInUser(harness);
    const { user: who, personalWorkspace } = await currentSessionOf(user);
    const workspaceId = personalWorkspace.id;
    // Other emails to the address, such as about the sign-in, may take a failure first.
    for (let failure = 0; failure < 3; failure += 1) email.failNextSendTo(who.email);
    await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey: 'vehicle',
        title: `${MARKER} car`,
        fields: { registrationExpiresOn: '2027-03-06', registrationNumber: `${MARKER}-1` },
      },
    });
    await harness.recordChangesPassedOn();
    await harness.remindersChecked();
    await user.raw('POST', '/v1/workspaces/{workspaceId}/captures', {
      params: { workspaceId },
      body: { text: `Call the ${MARKER} shop` },
    });
    await user.raw('POST', '/v1/workspaces/{workspaceId}/records', {
      params: { workspaceId },
      body: { typeKey: 'vehicle', title: MARKER, fields: { [MARKER]: MARKER } },
    });
    await harness.postInboundEmail(
      signedInboundEmail({
        to: `${MARKER}@inbox.omniva.local`,
        from: `${MARKER}@example.test`,
        subject: `Your ${MARKER} invoice`,
      }),
    );
    await harness.visitor().api.POST('/v1/auth/sign-in', {
      body: { email: `${MARKER}-${randomUUID()}@example.test`, password: PASSWORD },
    });
    await harness.visitor().raw('POST', FAILURE_PROBE_PATH, { body: { note: MARKER } });
  }

  it('log nothing a user wrote, whatever Omniva does and whatever goes wrong', async () => {
    const logs = new RecordingLogger();
    const email = new ScriptedEmailSender(testConfig());
    omniva = await OmnivaHarness.start({
      logger: logs,
      workerEmailSender: email,
      apiModules: [FailureProbeModule],
    });

    await aDayOfUseWithFaults(omniva, email);

    expect(logs.all().some((line) => line.includes('Unhandled Error'))).toBe(true);
    expect(logs.all().some((line) => line.includes('was not delivered'))).toBe(true);
    expect(logs.all().filter((line) => line.toLowerCase().includes(MARKER))).toEqual([]);
    expect(logs.all().filter((line) => line.includes(FAILURE_PROBE_CONTENT))).toEqual([]);
  });

  describe('error reports', () => {
    const sent: string[] = [];

    function sentryReports(): SentryErrorReports {
      return new SentryErrorReports({
        dsn: EU_TEST_DSN,
        environment: 'test',
        release: undefined,
        transport: (options) =>
          createTransport(options, (request) => {
            sent.push(
              typeof request.body === 'string'
                ? request.body
                : new TextDecoder().decode(request.body),
            );
            return Promise.resolve({ statusCode: 200 });
          }),
      });
    }

    it('reach Sentry for an unhandled error, with its stack and none of what the user sent', async () => {
      const reports = sentryReports();
      omniva = await OmnivaHarness.start({
        logger: new QuietOmnivaLogger(reports),
        apiModules: [FailureProbeModule],
      });
      sent.length = 0;

      await omniva
        .visitor()
        .raw('POST', FAILURE_PROBE_PATH, { body: { note: MARKER }, query: { q: MARKER } });
      await reports.flush();

      const reported = sent.join('\n');
      expect(reported).toContain('Unhandled Error');
      expect(reported).toContain('failure-probe.module');
      expect(reported.toLowerCase()).not.toContain(MARKER);
      expect(reported).not.toContain(FAILURE_PROBE_CONTENT);
      expect(reported).not.toMatch(/"(request|user|cookies|breadcrumbs)"/);
    });

    it('hold no field of a record when the API or the worker fails, whatever the error quotes', async () => {
      const reports = sentryReports();
      omniva = await OmnivaHarness.start({
        logger: new QuietOmnivaLogger(reports),
        apiModules: [FailureProbeModule],
        workerModules: [WorkerFailureProbeModule],
      });
      const user = await signedInUser(omniva);
      const { personalWorkspace } = await currentSessionOf(user);
      const workspaceId = personalWorkspace.id;
      await user.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: {
          typeKey: 'cost',
          title: RECORD_CONTENT.title,
          fields: {
            amount: Number(RECORD_CONTENT.amount),
            currency: 'EUR',
            spentOn: RECORD_CONTENT.date,
            category: RECORD_CONTENT.note,
          },
        },
      });
      await user.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: {
          typeKey: 'passport',
          title: 'My passport',
          fields: { documentNumber: RECORD_CONTENT.sensitive, expiresOn: '2032-01-01' },
        },
      });
      await uploadedFile(user, workspaceId, {
        name: RECORD_CONTENT.fileName,
        mediaType: 'application/pdf',
        bytes: PDF_BYTES,
      });
      await omniva.recordChangesPassedOn();
      // The API's endpoint fails on a request that carries the content, and the worker's job fails.
      await user.raw('POST', FAILURE_PROBE_PATH, {
        body: RECORD_CONTENT,
        query: { title: RECORD_CONTENT.title },
      });
      await omniva.recordChangesPassedOn();
      await reports.flush();

      const reported = sent.join('\n');
      expect(reported).toContain('Unhandled Error');
      expect(reported).toContain('failure-probe');
      expect(reported).toContain('The failure probe failed: Error');
      for (const content of [...Object.values(RECORD_CONTENT), FAILURE_PROBE_CONTENT]) {
        expect(reported).not.toContain(content);
      }
    });

    it('reach Sentry for every operational alert, grouped by the alert', async () => {
      const reports = sentryReports();
      omniva = await OmnivaHarness.start({ logger: new QuietOmnivaLogger(reports) });
      sent.length = 0;
      const workspaceId = randomUUID();

      new LoggedOperationalAlerts().raise({
        name: 'reminders.late',
        details: { workspaceId, late: 2 },
      });
      await reports.flush();

      const reported = sent.join('\n');
      expect(reported).toContain(
        `reminders.late {\\"workspaceId\\":\\"${workspaceId}\\",\\"late\\":2}`,
      );
      expect(reported).toContain(
        '"fingerprint":["OperationalAlert","reminders.late {\\"workspaceId\\":\\"<id>\\",\\"late\\":<n>}"]',
      );
    });
  });

  it('refuse to start production with nowhere to report errors to', () => {
    expect(() => testConfig({ SENTRY_ENVIRONMENT: 'production' })).toThrow(/SENTRY_DSN/);
    expect(
      testConfig({ SENTRY_ENVIRONMENT: 'production', SENTRY_DSN: EU_TEST_DSN }).errorReports,
    ).toMatchObject({ environment: 'production' });
  });

  it('refuse a Sentry address outside the EU', () => {
    expect(() => testConfig({ SENTRY_DSN: 'https://public@o1.ingest.us.sentry.io/1' })).toThrow(
      /SENTRY_DSN/,
    );
    expect(testConfig({ SENTRY_DSN: EU_TEST_DSN }).errorReports).toMatchObject({
      dsn: EU_TEST_DSN,
    });
  });
});
