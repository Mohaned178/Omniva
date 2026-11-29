import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { errorName } from '../platform/errors/error-name.js';
import { PassedDates } from './passed-dates.js';

/**
 * The worker's check for Key dates that have passed, every minute like the reminder check, so
 * a renewal rolls within a minute of the user's midnight. It needs no durable job of its own:
 * what has passed is in the Key-date collection, so a check missed while the worker was down
 * is made up by the first check after it starts. Checks run one at a time, and stopping the
 * worker waits for the one in progress.
 */
@Injectable()
export class PassedDateCheck implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PassedDateCheck.name);
  private latest: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private isStopping = false;

  constructor(
    private readonly passedDates: PassedDates,
    private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    void this.runNow().then(() => {
      this.scheduleNext();
    });
  }

  /** Runs a check once the one in progress, if any, has finished. */
  runNow(): Promise<void> {
    this.latest = this.latest.then(() => this.check());
    return this.latest;
  }

  async onModuleDestroy(): Promise<void> {
    this.isStopping = true;
    clearTimeout(this.timer);
    await this.latest;
  }

  private scheduleNext(): void {
    if (this.isStopping) return;
    this.timer = setTimeout(() => {
      void this.runNow().then(() => {
        this.scheduleNext();
      });
    }, this.config.reminderCheckIntervalMs);
  }

  private async check(): Promise<void> {
    if (this.isStopping) return;
    try {
      await this.passedDates.dealWithPassed();
    } catch (error) {
      // The next check tries again; the dates are still there to be found.
      this.logger.error(`The check for passed dates failed: ${errorName(error)}`);
    }
  }
}
