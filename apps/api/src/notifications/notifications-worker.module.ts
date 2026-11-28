import { Module } from '@nestjs/common';
import { DeliveryProblems } from './delivery-problems.js';
import { TrackedEmail } from './tracked-email.js';

/** Notifications & Digest, worker side: sends Omniva's emails to users and tracks their fate. */
@Module({
  providers: [DeliveryProblems, TrackedEmail],
  exports: [TrackedEmail],
})
export class NotificationsWorkerModule {}
