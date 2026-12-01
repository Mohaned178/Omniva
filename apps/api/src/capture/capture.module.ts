import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { RecordsModule } from '../records/records.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { CaptureSorting } from './capture-sorting.js';
import { Captures } from './captures.js';
import { CapturesController } from './captures.controller.js';
import { EmailCaptures } from './email-forwarding/email-captures.js';
import { EmailForwardingController } from './email-forwarding/email-forwarding.controller.js';
import { EmailIntake } from './email-forwarding/email-intake.js';
import { EmailIntakeController } from './email-forwarding/email-intake.controller.js';
import { EmailIntakeRateGuard } from './email-forwarding/email-intake-rate.guard.js';
import { ForwardingAddresses } from './email-forwarding/forwarding-addresses.js';
import { ForwardingSenders } from './email-forwarding/forwarding-senders.js';
import { ForwardingSettings } from './email-forwarding/forwarding-settings.js';

/**
 * Capture & Ingestion: raw input waiting in the Inbox until it is sorted (ADR 0005, ADR 0006),
 * whether typed, uploaded or forwarded by email.
 */
@Module({
  imports: [FilesModule, IdentityModule, RecordsModule, WorkspacesModule],
  controllers: [CapturesController, EmailForwardingController, EmailIntakeController],
  providers: [
    CaptureSorting,
    Captures,
    EmailCaptures,
    EmailIntake,
    EmailIntakeRateGuard,
    ForwardingAddresses,
    ForwardingSenders,
    ForwardingSettings,
  ],
})
export class CaptureModule {}
