import { Module } from '@nestjs/common';
import { DeliveryProblems } from './delivery-problems.js';
import { MailboxEmail } from './mailbox-email.js';

/** Notifications & Digest, worker side: sends Omniva's emails to users and tracks their fate. */
@Module({
  providers: [DeliveryProblems, MailboxEmail],
  exports: [MailboxEmail],
})
export class NotificationsWorkerModule {}
