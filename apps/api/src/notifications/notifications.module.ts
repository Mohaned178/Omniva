import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { DeliveryProblems } from './delivery-problems.js';
import { EmailDeliveryFailures } from './email-delivery-failures.js';
import { EmailDeliveryController } from './email-delivery.controller.js';
import { EmailEvents } from './email-events.js';
import { EmailEventsController } from './email-events.controller.js';
import { TrackedEmail } from './tracked-email.js';
import { TestNotifications } from './test-notifications.js';

/**
 * Notifications & Digest, API side (ADR 0006): whether Omniva's emails reach each user, what
 * the mail provider reports about them, and a test notification.
 */
@Module({
  imports: [IdentityModule],
  controllers: [EmailDeliveryController, EmailEventsController],
  providers: [
    DeliveryProblems,
    EmailDeliveryFailures,
    EmailEvents,
    TrackedEmail,
    TestNotifications,
  ],
})
export class NotificationsModule {}
