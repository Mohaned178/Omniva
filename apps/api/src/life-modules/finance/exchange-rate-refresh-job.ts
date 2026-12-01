import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue, type QueuePolicy } from '../../platform/jobs/job-queue.js';
import { ExchangeRateCache } from '../../platform/rates/exchange-rate-cache.js';
import { ExchangeRateSource } from '../../platform/rates/exchange-rate-source.js';

const REFRESH_QUEUE = 'finance.refresh-exchange-rates';
/** Every day at 17:30 UTC, after the European Central Bank's afternoon publication. */
const REFRESH_EVERY_DAY = '30 17 * * *';
const POLLING_INTERVAL_SECONDS = 60;

const REFRESH_POLICY: QueuePolicy = {
  retryLimit: 5,
  expireInSeconds: 5 * 60,
  /** Holds no data, so a week's runs are kept for diagnosing it. */
  retentionSeconds: 7 * 24 * 60 * 60,
};

/**
 * Keeps the cache of published exchange rates fresh (GLOSSARY.md, Exchange rate) as a durable
 * job: daily, and once at start-up when the cache is cold, so conversions never wait a day.
 * A refresh stores what the provider published as it is, so repeating one changes nothing
 * (CODING_STANDARDS §8). The rates are not personal data, and the job touches no user's.
 */
@Injectable()
export class ExchangeRateRefreshJob implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExchangeRateRefreshJob.name);

  constructor(
    private readonly jobs: JobQueue,
    private readonly source: ExchangeRateSource,
    private readonly cache: ExchangeRateCache,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.jobs.declareQueue(REFRESH_QUEUE, REFRESH_POLICY);
    await this.jobs.schedule(REFRESH_QUEUE, REFRESH_EVERY_DAY);
    await this.jobs.work(REFRESH_QUEUE, { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS }, () =>
      this.refresh(),
    );
    if ((await this.cache.read()) === undefined) await this.refreshOnceAtStart();
  }

  /** Fetches the provider's latest rates and caches them; rejects, to be retried, when it cannot. */
  async refresh(): Promise<void> {
    await this.cache.store(await this.source.latest());
  }

  /** A provider that is down at start-up must not stop the worker: the daily job tries again. */
  private async refreshOnceAtStart(): Promise<void> {
    try {
      await this.refresh();
    } catch {
      this.logger.warn('Exchange rates could not be fetched at start-up');
    }
  }
}
