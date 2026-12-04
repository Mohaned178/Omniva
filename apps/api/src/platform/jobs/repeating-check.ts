import type { Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { errorName } from '../errors/error-name.js';

/**
 * A check the worker repeats on a timer and needs no durable job of its own, because what is
 * due lives in the records: a check missed while the worker was down is made up by the first
 * one after it starts (ADR 0012). Checks run one at a time, and stopping the worker waits for
 * the one in progress, so no send is cut off halfway.
 */
export abstract class RepeatingCheck implements OnApplicationBootstrap, OnModuleDestroy {
  protected abstract readonly logger: Logger;
  private latest: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private isStopping = false;

  /** What a check does. A failure is logged and the next check tries again. */
  protected abstract perform(): Promise<void>;
  protected abstract readonly intervalMs: number;
  /** Names the check in the log when it fails. */
  protected abstract readonly name: string;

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
    }, this.intervalMs);
  }

  private async check(): Promise<void> {
    if (this.isStopping) return;
    try {
      await this.perform();
    } catch (error) {
      this.logger.error(`The ${this.name} failed: ${errorName(error)}`);
    }
  }
}
