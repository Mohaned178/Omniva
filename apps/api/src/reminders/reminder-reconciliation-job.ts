import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { JobQueue, type QueuePolicy } from '../platform/jobs/job-queue.js';
import { ReminderReconciliation } from './reminder-reconciliation.js';

const RECONCILE_QUEUE = 'reminders.reconcile';
/**
 * Every day at 00:15 UTC, early in the morning across Europe. Each run repairs the whole
 * future schedule at once, so a notice lost at any time is back within a day; a notice stays
 * due until its Key date has passed, so one repaired on the day it was due still goes out that
 * day (ADR 0012). A notice whose day ends within that day may still be missed, which is why
 * the alert asks an operator to look.
 */
const RECONCILE_EVERY_DAY = '15 0 * * *';
const POLLING_INTERVAL_SECONDS = 60;

const RECONCILE_POLICY: QueuePolicy = {
  retryLimit: 5,
  expireInSeconds: 60 * 60,
  /** Holds no data, so a week's runs are kept for diagnosing it. */
  retentionSeconds: 7 * 24 * 60 * 60,
};

/** Runs the reconciliation once a day as a durable job, so a day missed while down is retried. */
@Injectable()
export class ReminderReconciliationJob implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly reconciliation: ReminderReconciliation,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.jobs.declareQueue(RECONCILE_QUEUE, RECONCILE_POLICY);
    await this.jobs.schedule(RECONCILE_QUEUE, RECONCILE_EVERY_DAY);
    await this.jobs.work(
      RECONCILE_QUEUE,
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      () => this.reconciliation.reconcile(),
    );
  }
}
