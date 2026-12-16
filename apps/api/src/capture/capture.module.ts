import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { RecordsModule } from '../records/records.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { CaptureSearch } from './capture-search.js';
import { CaptureSorting } from './capture-sorting.js';
import { Captures } from './captures.js';
import { CapturesController } from './captures.controller.js';
import { EmailCaptures } from './email-forwarding/email-captures.js';
import { EmailForwardingController } from './email-forwarding/email-forwarding.controller.js';
import { EmailIntake } from './email-forwarding/email-intake.js';
import { EmailIntakeController } from './email-forwarding/email-intake.controller.js';
import { EmailForwardingOnGuard } from './email-forwarding/email-forwarding-on.guard.js';
import { EmailIntakeRateGuard } from './email-forwarding/email-intake-rate.guard.js';
import { ForwardingAddresses } from './email-forwarding/forwarding-addresses.js';
import { ForwardingSenders } from './email-forwarding/forwarding-senders.js';
import { ForwardingSettings } from './email-forwarding/forwarding-settings.js';
import { CaptureSuggestionDeclaration } from './suggestions/capture-suggestion-declaration.js';
import { ShownSuggestions } from './suggestions/shown-suggestions.js';
import { SuggestionDecisions } from './suggestions/suggestion-decisions.js';
import { SuggestionRequests } from './suggestions/suggestion-requests.js';

/**
 * Capture & Ingestion: raw input waiting in the Inbox until it is sorted (ADR 0005, ADR 0006),
 * whether typed, uploaded or forwarded by email.
 */
@Module({
  imports: [FilesModule, IdentityModule, RecordsModule, WorkspacesModule],
  controllers: [CapturesController, EmailForwardingController, EmailIntakeController],
  providers: [
    CaptureSearch,
    CaptureSorting,
    CaptureSuggestionDeclaration,
    Captures,
    EmailCaptures,
    EmailIntake,
    EmailForwardingOnGuard,
    EmailIntakeRateGuard,
    ForwardingAddresses,
    ForwardingSenders,
    ForwardingSettings,
    ShownSuggestions,
    SuggestionDecisions,
    SuggestionRequests,
  ],
  exports: [CaptureSearch],
})
export class CaptureModule {}
