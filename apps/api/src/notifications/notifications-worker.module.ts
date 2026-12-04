import { Module } from '@nestjs/common';
import { IdentityWorkerModule } from '../identity/identity-worker.module.js';
import { WorkspacesWorkerModule } from '../workspaces/workspaces-worker.module.js';
import { DeliveryProblems } from './delivery-problems.js';
import { TrackedEmail } from './tracked-email.js';
import { WorkspaceRecipients } from './workspace-recipients.js';

/** Notifications & Digest, worker side: sends Omniva's emails to users and tracks their fate. */
@Module({
  imports: [IdentityWorkerModule, WorkspacesWorkerModule],
  providers: [DeliveryProblems, TrackedEmail, WorkspaceRecipients],
  exports: [TrackedEmail, WorkspaceRecipients],
})
export class NotificationsWorkerModule {}
