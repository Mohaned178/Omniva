import { Injectable, Logger } from '@nestjs/common';
import { OperationalAlerts } from '../platform/alerts/operational-alerts.js';
import { Clock } from '../platform/clock/clock.js';
import { AppConfig } from '../platform/config/app-config.js';
import { SentEmails } from '../platform/email/sent-emails.js';
import { RepeatingCheck } from '../platform/jobs/repeating-check.js';

const QUOTA_ALERT = 'email.daily-quota-near';
/** Warned at four fifths, while there is still room to stop a flood of sign-ups. */
const WARN_AT = 0.8;
const CHECK_INTERVAL_MS = 15 * 60_000;
const DAY_LENGTH = 'YYYY-MM-DD'.length;

/**
 * Alerts Omniva's operators once a day when the emails sent that day reach 80% of the mail
 * provider's daily quota (spec, Operations; ADR 0023).
 */
@Injectable()
export class EmailQuotaCheck extends RepeatingCheck {
  protected readonly logger = new Logger(EmailQuotaCheck.name);
  protected readonly name = 'email quota check';
  protected readonly intervalMs = CHECK_INTERVAL_MS;
  /** The day already alerted about, so one day raises one alert however often it is checked. */
  private alertedOn: string | undefined;

  constructor(
    private readonly sent: SentEmails,
    private readonly config: AppConfig,
    private readonly alerts: OperationalAlerts,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected async perform(): Promise<void> {
    const today = this.clock.now().toISOString().slice(0, DAY_LENGTH);
    if (this.alertedOn === today) return;
    const sentToday = await this.sent.countToday();
    const quota = this.config.emailDailyQuota;
    if (sentToday < quota * WARN_AT) return;
    this.alertedOn = today;
    this.alerts.raise({ name: QUOTA_ALERT, details: { sentToday, quota } });
  }
}
