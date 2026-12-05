import { Module } from '@nestjs/common';
import { RecordsWorkerModule } from '../records/records-worker.module.js';
import { ExportedCaptures } from './exported-captures.js';
import { InboxSize } from './inbox-size.js';
import { SenderVerificationHandler } from './email-forwarding/sender-verification-handler.js';
import { CaptureSuggestionHandler } from './suggestions/capture-suggestion-handler.js';
import { CaptureSuggestionRules } from './suggestions/capture-suggestion-rules.js';
import { CaptureSuggestions } from './suggestions/capture-suggestions.js';

/**
 * Capture & Ingestion, worker side: emails the links that verify forwarding senders, and
 * works out what each new Capture may be, and tells how much waits in the Inbox.
 */
@Module({
  imports: [RecordsWorkerModule],
  providers: [
    CaptureSuggestionHandler,
    CaptureSuggestionRules,
    CaptureSuggestions,
    ExportedCaptures,
    InboxSize,
    SenderVerificationHandler,
  ],
  exports: [ExportedCaptures, InboxSize],
})
export class CaptureWorkerModule {}
