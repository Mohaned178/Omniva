import { Module } from '@nestjs/common';
import { IdentityWorkerModule } from '../identity/identity-worker.module.js';
import { WorkspacesWorkerModule } from '../workspaces/workspaces-worker.module.js';
import { DeliveryProblems } from './delivery-problems.js';
import { EmailDeliveryFailures } from './email-delivery-failures.js';
import { EmailQuotaCheck } from './email-quota-check.js';
import { DeliveryFailureSpikeCheck } from './delivery-failure-spike-check.js';
import { TrackedEmail } from './tracked-email.js';
import { WorkspaceRecipients } from './workspace-recipients.js';

/**
 * Notifications & Digest, worker side: sends Omniva's emails to users, tracks their fate, and
 * alerts the operators to a spike of failures and to the day's email quota running out.
 */
@Module({
  imports: [IdentityWorkerModule, WorkspacesWorkerModule],
  providers: [
    DeliveryProblems,
    EmailDeliveryFailures,
    DeliveryFailureSpikeCheck,
    EmailQuotaCheck,
    TrackedEmail,
    WorkspaceRecipients,
  ],
  exports: [TrackedEmail, WorkspaceRecipients],
})
export class NotificationsWorkerModule {}
