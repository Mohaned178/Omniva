import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { RepeatingCheck } from '../platform/jobs/repeating-check.js';
import { ReminderDeliveries } from './reminder-deliveries.js';

/** The worker's check for due reminders, every minute (ADR 0012). */
@Injectable()
export class ReminderDueCheck extends RepeatingCheck {
  protected readonly logger = new Logger(ReminderDueCheck.name);
  protected readonly name = 'reminder check';
  protected readonly intervalMs: number;

  constructor(
    private readonly deliveries: ReminderDeliveries,
    config: AppConfig,
  ) {
    super();
    this.intervalMs = config.reminderCheckIntervalMs;
  }

  protected perform(): Promise<void> {
    return this.deliveries.deliverDue();
  }
}
