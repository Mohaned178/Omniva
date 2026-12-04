import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../platform/config/app-config.js';
import { RepeatingCheck } from '../../platform/jobs/repeating-check.js';
import { DigestDeliveries } from './digest-deliveries.js';

/** The worker's check for digests that are due, on the same beat as the reminder check. */
@Injectable()
export class DigestDueCheck extends RepeatingCheck {
  protected readonly logger = new Logger(DigestDueCheck.name);
  protected readonly name = 'digest check';
  protected readonly intervalMs: number;

  constructor(
    private readonly deliveries: DigestDeliveries,
    config: AppConfig,
  ) {
    super();
    this.intervalMs = config.reminderCheckIntervalMs;
  }

  protected perform(): Promise<void> {
    return this.deliveries.deliverDue();
  }
}
