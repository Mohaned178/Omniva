import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { RepeatingCheck } from '../platform/jobs/repeating-check.js';
import { LateReminders } from './late-reminders.js';

/** The worker's look for Late reminders, as often as it checks for due ones (spec, Operations). */
@Injectable()
export class LateReminderCheck extends RepeatingCheck {
  protected readonly logger = new Logger(LateReminderCheck.name);
  protected readonly name = 'late reminder check';
  protected readonly intervalMs: number;

  constructor(
    private readonly lateReminders: LateReminders,
    config: AppConfig,
  ) {
    super();
    this.intervalMs = config.reminderCheckIntervalMs;
  }

  protected perform(): Promise<void> {
    return this.lateReminders.check();
  }
}
