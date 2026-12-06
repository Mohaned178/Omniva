import { Injectable, Logger } from '@nestjs/common';
import { OperationalAlerts } from '../platform/alerts/operational-alerts.js';
import { Clock } from '../platform/clock/clock.js';
import { RepeatingCheck } from '../platform/jobs/repeating-check.js';
import { EmailDeliveryFailures } from './email-delivery-failures.js';

const SPIKE_ALERT = 'email.delivery-failures-spiking';
/**
 * Far more failures in an hour than a beta of 10–30 people meets by chance, as when the mail
 * provider is down or Omniva's sending domain is refused.
 */
const SPIKE_FAILURES = 10;
const SPIKE_WINDOW_MINUTES = 60;
const MS_PER_MINUTE = 60_000;
const CHECK_INTERVAL_MS = 5 * MS_PER_MINUTE;

/**
 * Alerts Omniva's operators while emails fail more than usual (spec, Operations): ten or more
 * within the last hour, as the provider reports them or as sends fail.
 */
@Injectable()
export class DeliveryFailureSpikeCheck extends RepeatingCheck {
  protected readonly logger = new Logger(DeliveryFailureSpikeCheck.name);
  protected readonly name = 'delivery failure check';
  protected readonly intervalMs = CHECK_INTERVAL_MS;

  constructor(
    private readonly failures: EmailDeliveryFailures,
    private readonly alerts: OperationalAlerts,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected async perform(): Promise<void> {
    const since = new Date(this.clock.now().getTime() - SPIKE_WINDOW_MINUTES * MS_PER_MINUTE);
    await this.failures.forgetBefore(since);
    const failures = await this.failures.countSince(since);
    if (failures < SPIKE_FAILURES) return;
    this.alerts.raise({
      name: SPIKE_ALERT,
      details: { failures, withinMinutes: SPIKE_WINDOW_MINUTES },
    });
  }
}
