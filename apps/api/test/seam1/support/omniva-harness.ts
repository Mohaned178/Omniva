import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { DynamicModule, INestApplication, LoggerService, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import { createApiClient, type ApiClient } from '@omniva/api-client';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { RecordedProductEvent } from '@omniva/domain-rules';
import { ApiModule } from '../../../src/api.module.js';
import { readMeasurements, type Measurements } from '../../../src/measurement/measurements.js';
import { ExchangeRateRefreshJob } from '../../../src/life-modules/finance/exchange-rate-refresh-job.js';
import { PassedDateCheck } from '../../../src/automation/passed-date-check.js';
import { configureApi } from '../../../src/configure-api.js';
import { buildOpenApiDocument } from '../../../src/openapi/build-openapi-document.js';
import { OperationalAlerts } from '../../../src/platform/alerts/operational-alerts.js';
import type { OperationalAlert } from '../../../src/platform/alerts/operational-alert.js';
import type { AppConfig } from '../../../src/platform/config/app-config.js';
import { Clock } from '../../../src/platform/clock/clock.js';
import { DatabaseClient } from '../../../src/platform/database/database-client.js';
import { EmailSender } from '../../../src/platform/email/email-sender.js';
import { FILE_REMOVAL_QUEUE } from '../../../src/files/removal/file-removal-queue.js';
import { FILE_SCAN_QUEUE, type FileScanJob } from '../../../src/files/scan/file-scan-queue.js';
import { MalwareScanner } from '../../../src/platform/scanning/malware-scanner.js';
import { FileStorage } from '../../../src/platform/storage/file-storage.js';
import { EXCHANGE_RATES_CACHE_KEY } from '../../../src/platform/rates/exchange-rates-cache-key.js';
import { ExchangeRateSource } from '../../../src/platform/rates/exchange-rate-source.js';
import { Redis } from 'ioredis';
import { ScriptedExchangeRates } from './scripted-exchange-rates.js';
import { JobQueue } from '../../../src/platform/jobs/job-queue.js';
import type { RecordChangeNotification } from '../../../src/records/change-notifications/record-change-notification.js';
import { RECORD_CHANGE_QUEUE } from '../../../src/records/change-notifications/record-change-queue.js';
import { FullExportSweep } from '../../../src/portability/full-export/full-export-sweep.js';
import { DigestDueCheck } from '../../../src/notifications/digest/digest-due-check.js';
import { EmailQuotaCheck } from '../../../src/notifications/email-quota-check.js';
import { DeliveryFailureSpikeCheck } from '../../../src/notifications/delivery-failure-spike-check.js';
import { LateReminderCheck } from '../../../src/reminders/late-reminder-check.js';
import { ReminderDueCheck } from '../../../src/reminders/reminder-due-check.js';
import { ReminderReconciliation } from '../../../src/reminders/reminder-reconciliation.js';
import { ScopedDatabase } from '../../../src/platform/database/scoped-database.js';
import { SecurityLog } from '../../../src/identity/security-log/security-log.js';
import { EncryptedFileStorage } from '../../../src/platform/storage/encrypted-file-storage.js';
import { WorkspaceKeys } from '../../../src/platform/encryption/workspace-keys.js';
import { WorkerModule } from '../../../src/worker.module.js';
import { ControllableClock } from './controllable-clock.js';
import { inboundRequestBody, type InboundPost } from './inbound-email.js';
import { withDatabaseAdmin } from './database-admin.js';
import { MailCatcher } from './mail-catcher.js';
import { RecordingAlerts } from './recording-alerts.js';
import { TEST_DATABASE_URL, testConfig } from './test-environment.js';
import { Visitor, type VisitorOptions } from './visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
/** The worker takes a queued job within a poll or two; this is far beyond that. */
const QUEUE_TIMEOUT_MS = 15_000;
const QUEUE_POLL_MS = 100;

export interface HarnessOptions {
  /** Environment overrides, for example pointing Redis at an address where nothing listens. */
  readonly environment?: Readonly<Record<string, string | undefined>>;
  /** Extra modules mounted in the API, such as test-only probe endpoints. */
  readonly apiModules?: readonly Type[];
  /** Extra modules mounted in the worker, such as test-only subscribers to record changes. */
  readonly workerModules?: readonly Type[];
  /** Sends the worker's email in place of the real sender, such as one that injects faults. */
  readonly workerEmailSender?: EmailSender;
  /** Scans files in the worker in place of ClamAV, such as a scanner that breaks. */
  readonly workerScanner?: MalwareScanner;
  /** Sends the API's own email, such as test notifications, in place of the real sender. */
  readonly apiEmailSender?: EmailSender;
  /** The provider of exchange rates the worker fetches from; by default one that is down. */
  readonly exchangeRates?: ScriptedExchangeRates;
  /** Where the API and the worker log; by default nowhere. */
  readonly logger?: LoggerService;
}

/** A further worker process, as during a deploy when the old and new workers overlap. */
export interface AnotherWorker {
  remindersChecked(): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Omniva running for real: the API on a free port and the worker, against real PostgreSQL
 * and Redis, sharing one controllable clock, with Mailpit catching outgoing email.
 */
export class OmnivaHarness {
  readonly mail = new MailCatcher();
  private readonly alerts = new RecordingAlerts();
  private worker: TestingModule | undefined;

  private constructor(
    readonly api: ApiClient,
    readonly clock: ControllableClock,
    private readonly config: AppConfig,
    private readonly apiApp: INestApplication,
    private readonly apiUrl: string,
    private readonly workerOptions: Pick<
      HarnessOptions,
      'workerModules' | 'workerEmailSender' | 'workerScanner' | 'logger'
    >,
    private readonly exchangeRates: ScriptedExchangeRates,
  ) {}

  static async start(options: HarnessOptions = {}): Promise<OmnivaHarness> {
    const clock = new ControllableClock(HARNESS_START);
    const config = testConfig(options.environment);
    const exchangeRates = options.exchangeRates ?? new ScriptedExchangeRates();

    const apiApp = (
      await compile([ApiModule.forRoot(config), ...(options.apiModules ?? [])], {
        clock,
        emailSender: options.apiEmailSender,
        exchangeRates,
      })
    ).createNestApplication<NestExpressApplication>({ logger: options.logger ?? false });
    configureApi(apiApp, config);
    await apiApp.listen(0, '127.0.0.1');
    const { port } = apiApp.getHttpServer().address() as AddressInfo;

    const apiUrl = `http://127.0.0.1:${String(port)}`;
    const harness = new OmnivaHarness(
      createApiClient(apiUrl),
      clock,
      config,
      apiApp,
      apiUrl,
      options,
      exchangeRates,
    );
    await harness.startWorker();
    await harness.mail.clear();
    return harness;
  }

  /** A new person using Omniva through the web app, with no session yet. */
  visitor(options: VisitorOptions = {}): Visitor {
    return new Visitor(this.apiUrl, this.config.webOrigin, options);
  }

  /**
   * Posts an email event to the webhook as the mail provider does: from its own servers, so
   * with no browser Origin and no session.
   */
  async postEmailEvent(payload: unknown): Promise<Response> {
    return fetch(new URL('/v1/email-events', this.apiUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  /** Posts an email to the intake webhook as the mail provider would. */
  async postInboundEmail(post: InboundPost): Promise<Response> {
    return fetch(new URL('/v1/email-intake', this.apiUrl), {
      method: 'POST',
      ...inboundRequestBody(post),
    });
  }

  /** The API's OpenAPI document, built from the running application's routes. */
  openApiDocument(): OpenAPIObject {
    return buildOpenApiDocument(this.apiApp);
  }

  /**
   * The API's own scoped database access, for tests that bypass the application gate to prove
   * PostgreSQL refuses other workspaces' rows by itself (ADR 0018).
   */
  scopedDatabase(): ScopedDatabase {
    return this.apiApp.get(ScopedDatabase);
  }

  /** Where uploaded files are kept, for tests that look at the stored bytes themselves. */
  fileStorage(): FileStorage {
    return this.apiApp.get(FileStorage);
  }

  /** The bytes object storage holds for a file, exactly as kept there. */
  async storedBytesOf(fileId: string): Promise<Buffer> {
    const objectKey = await objectKeyOf(fileId);
    const chunks: Buffer[] = [];
    for await (const chunk of await this.fileStorage().read(objectKey))
      chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  /**
   * A file's bytes opened with the given workspace's key, as the application opens them: they
   * come back only for the workspace that owns the file.
   */
  async readFileAsWorkspace(workspaceId: string, fileId: string): Promise<Buffer> {
    const stream = await this.apiApp
      .get(EncryptedFileStorage)
      .read(workspaceId, await objectKeyOf(fileId));
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  /** Destroys the workspace's key, as User deletion does (GLOSSARY.md, Crypto-shredding). */
  async shredWorkspaceKey(workspaceId: string): Promise<void> {
    await this.apiApp.get(WorkspaceKeys).shred(workspaceId);
  }

  /**
   * Queues a file's scan again, as when pg-boss delivers a job a second time (it delivers at
   * least once).
   */
  async queueFileScanAgain(job: FileScanJob): Promise<void> {
    await this.apiApp.get(JobQueue).send(FILE_SCAN_QUEUE, job);
  }

  /** Records a full export in the user's Security log and announces it, as the export does. */
  async recordFullExport(userId: string, device: string): Promise<void> {
    await this.apiApp
      .get(SecurityLog)
      .record(userId, { kind: 'full-export-made', device, notice: {} });
  }

  /** The API's own database connection with no scope at all, as a forgetful query would use it. */
  unscopedDatabase(): DatabaseClient {
    return this.apiApp.get(DatabaseClient);
  }

  /**
   * Waits until the worker has passed on every record change notification queued so far, so
   * what derives from records, such as the reminder schedule, has caught up.
   */
  async recordChangesPassedOn(): Promise<void> {
    await queueEmptied(RECORD_CHANGE_QUEUE, 'Record changes were not passed on in time');
  }

  /** Waits until the worker has taken every file queued for removal out of object storage. */
  async filesRemoved(): Promise<void> {
    await queueEmptied(FILE_REMOVAL_QUEUE, 'Files were not removed in time');
  }

  /**
   * Queues a record change notification again, as when pg-boss delivers a job a second time
   * (it delivers at least once).
   */
  async queueRecordChangeAgain(notification: RecordChangeNotification): Promise<void> {
    await this.apiApp.get(JobQueue).send(RECORD_CHANGE_QUEUE, notification);
  }

  /**
   * Runs one full reminder check in the worker after any in progress, and waits for it: the
   * worker also checks on its own timer, so this only makes "has it checked since?" certain.
   */
  async remindersChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await remindersCheckedIn(this.worker);
  }

  /** Runs one look for Late reminders in the worker after any in progress, and waits for it. */
  async lateRemindersChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(LateReminderCheck, { strict: false }).runNow();
  }

  /** Runs one look for a spike of email delivery failures in the worker, and waits for it. */
  async deliveryFailuresChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(DeliveryFailureSpikeCheck, { strict: false }).runNow();
  }

  /** Runs one look at how many emails went out today in the worker, and waits for it. */
  async emailQuotaChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(EmailQuotaCheck, { strict: false }).runNow();
  }

  /** Runs one full check for due digests in the worker after any in progress, and waits for it. */
  async digestsChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(DigestDueCheck, { strict: false }).runNow();
  }

  /** Runs one sweep of the worker that takes exports past their time out of storage, and waits. */
  async fullExportsSwept(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(FullExportSweep, { strict: false }).runNow();
  }

  /**
   * Runs one full check for Key dates that have passed in the worker, after any in progress,
   * and waits for it: the worker also checks on its own timer.
   */
  async passedDatesChecked(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(PassedDateCheck, { strict: false }).runNow();
  }

  /**
   * Runs the refresh of the cached exchange rates in the worker now, and waits for it; it
   * rejects when the provider cannot be reached, as the job would, to be retried.
   */
  async exchangeRatesRefreshed(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(ExchangeRateRefreshJob, { strict: false }).refresh();
  }

  /** What Redis holds of the exchange rates, and for how many seconds more it will. */
  async cachedExchangeRates(): Promise<{ text: string; secondsToLive: number }> {
    const redis = new Redis(this.config.redisUrl);
    try {
      const key = EXCHANGE_RATES_CACHE_KEY;
      return { text: (await redis.get(key)) ?? '', secondsToLive: await redis.ttl(key) };
    } finally {
      redis.disconnect();
    }
  }

  /** Everything Redis holds under keys matching the pattern, and for how many seconds more. */
  async redisEntries(
    pattern: string,
  ): Promise<readonly { key: string; value: string; secondsToLive: number }[]> {
    const redis = new Redis(this.config.redisUrl);
    try {
      const keys = await redis.keys(pattern);
      return await Promise.all(
        keys.map(async (key) => ({
          key,
          value: (await redis.get(key)) ?? '',
          secondsToLive: await redis.ttl(key),
        })),
      );
    } finally {
      redis.disconnect();
    }
  }

  /** Runs the daily reconciliation of the reminder schedule in the worker now, and waits for it. */
  async scheduleReconciled(): Promise<void> {
    if (!this.worker) throw new Error('The worker is not running');
    await this.worker.get(ReminderReconciliation, { strict: false }).reconcile();
  }

  /** Everything measured so far, read as the measurement report reads it. */
  async measurements(): Promise<Measurements> {
    return readMeasurements(TEST_DATABASE_URL);
  }

  /** The Product events noted so far, as the measurement report reads them. */
  async measuredEvents(): Promise<readonly RecordedProductEvent[]> {
    return (await this.measurements()).events;
  }

  /** The operational alerts the workers raised of one kind, in the order they came. */
  alertsNamed(name: string): readonly OperationalAlert[] {
    return this.alerts.named(name);
  }

  /** The operational alerts the workers raised about a workspace. */
  alertsAbout(workspaceId: string): readonly OperationalAlert[] {
    return this.alerts.about(workspaceId);
  }

  async startWorker(): Promise<void> {
    if (this.worker) return;
    this.worker = await this.newWorker(this.workerOptions.workerEmailSender);
  }

  /** A second worker beside the first, sending its email with the real sender. */
  async startAnotherWorker(): Promise<AnotherWorker> {
    const worker = await this.newWorker(undefined);
    return {
      remindersChecked: () => remindersCheckedIn(worker),
      stop: () => stopAtOnce(worker),
    };
  }

  async stopWorker(): Promise<void> {
    if (this.worker) await stopAtOnce(this.worker);
    this.worker = undefined;
  }

  async stop(): Promise<void> {
    await this.stopWorker();
    await this.apiApp.close();
  }

  private async newWorker(emailSender: EmailSender | undefined): Promise<TestingModule> {
    const worker = await compile(
      [WorkerModule.forRoot(this.config), ...(this.workerOptions.workerModules ?? [])],
      {
        clock: this.clock,
        emailSender,
        alerts: this.alerts,
        scanner: this.workerOptions.workerScanner,
        exchangeRates: this.exchangeRates,
      },
    );
    worker.useLogger(this.workerOptions.logger ?? false);
    await worker.init();
    return worker;
  }
}

/** A check the worker repeats on a timer; stopping it waits for the one in progress. */
interface TimedCheck {
  onModuleDestroy(): Promise<void>;
}

const TIMED_CHECKS: readonly Type<TimedCheck>[] = [
  ReminderDueCheck,
  LateReminderCheck,
  DeliveryFailureSpikeCheck,
  EmailQuotaCheck,
  DigestDueCheck,
  FullExportSweep,
  PassedDateCheck,
];

/**
 * Stops a worker as its process ending would: every timed check is told to stop at once, before
 * any is waited for. Closing alone stops them module by module, so one check could start again,
 * and send, while the worker waited for another to finish.
 */
async function stopAtOnce(worker: TestingModule): Promise<void> {
  await Promise.all(
    TIMED_CHECKS.map((check) => worker.get(check, { strict: false }).onModuleDestroy()),
  );
  await worker.close();
}

async function remindersCheckedIn(worker: TestingModule): Promise<void> {
  await worker.get(ReminderDueCheck, { strict: false }).runNow();
}

/** Waits until the worker has done every job queued so far on the queue. */
async function queueEmptied(queue: string, failure: string): Promise<void> {
  const deadline = Date.now() + QUEUE_TIMEOUT_MS;
  while ((await pendingJobs(queue)) > 0) {
    if (Date.now() > deadline) throw new Error(failure);
    await sleep(QUEUE_POLL_MS);
  }
}

/** Jobs on the queue not yet done, read straight from pg-boss's table. */
async function pendingJobs(queue: string): Promise<number> {
  return withDatabaseAdmin(async (admin) => {
    const { rows } = await admin.query<{ pending: number }>(
      `SELECT count(*)::int AS pending FROM pgboss.job
       WHERE name = $1 AND state IN ('created', 'retry', 'active')`,
      [queue],
    );
    return rows[0]?.pending ?? 0;
  });
}

interface Overrides {
  readonly clock: Clock;
  readonly emailSender?: EmailSender | undefined;
  readonly alerts?: OperationalAlerts;
  readonly scanner?: MalwareScanner | undefined;
  readonly exchangeRates: ExchangeRateSource;
}

function compile(
  modules: readonly (DynamicModule | Type)[],
  { clock, emailSender, alerts, scanner, exchangeRates }: Overrides,
): Promise<TestingModule> {
  const withClock = Test.createTestingModule({ imports: [...modules] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(ExchangeRateSource)
    .useValue(exchangeRates);
  const withAlerts =
    alerts === undefined
      ? withClock
      : withClock.overrideProvider(OperationalAlerts).useValue(alerts);
  const builder =
    scanner === undefined
      ? withAlerts
      : withAlerts.overrideProvider(MalwareScanner).useValue(scanner);
  return (
    emailSender === undefined
      ? builder
      : builder.overrideProvider(EmailSender).useValue(emailSender)
  ).compile();
}

async function objectKeyOf(fileId: string): Promise<string> {
  const objectKey = await withDatabaseAdmin(async (admin) => {
    const { rows } = await admin.query<{ objectKey: string }>(
      'SELECT object_key AS "objectKey" FROM stored_file WHERE id = $1',
      [fileId],
    );
    return rows[0]?.objectKey;
  });
  if (objectKey === undefined) throw new Error('No such file');
  return objectKey;
}
