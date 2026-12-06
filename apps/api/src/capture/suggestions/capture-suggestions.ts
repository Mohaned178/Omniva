import { Injectable } from '@nestjs/common';
import { suggestForCapture } from '@omniva/domain-rules';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordNames } from '../../records/record-names.js';
import { CaptureSuggestionRules } from './capture-suggestion-rules.js';
import type { CaptureSuggestionJob } from './capture-suggestion-queue.js';

/** How many waiting Captures a new one is compared with, newest first. */
const CAPTURES_COMPARED = 500;

/**
 * Worker side: works out what a new Capture may be, by rule, and keeps it as suggestions for
 * the user to confirm (spec F75, F76). It changes nothing else. Safe to run again for the
 * same Capture: a suggestion is stored once.
 */
@Injectable()
export class CaptureSuggestions {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly records: RecordNames,
    private readonly rules: CaptureSuggestionRules,
    private readonly clock: Clock,
  ) {}

  async compute({ workspaceId, captureId }: CaptureSuggestionJob): Promise<void> {
    await this.database.$scopedTransaction({ workspaceId }, async (transaction) => {
      const waiting = await transaction.capture.findMany({
        where: { workspaceId, sortedAt: null },
        orderBy: [{ capturedAt: 'desc' }, { id: 'asc' }],
        take: CAPTURES_COMPARED,
        select: { id: true, text: true, emailSender: true, emailSubject: true },
      });
      const capture = waiting.find(({ id }) => id === captureId);
      // A Capture already sorted, or gone, needs no suggestion.
      if (capture === undefined) return;
      const suggestions = suggestForCapture(this.rules.all(), {
        capture,
        otherCaptures: waiting.filter(({ id }) => id !== captureId),
        knownRecords: await this.records.inUseIn(transaction, workspaceId, 'subscriptions'),
      });
      await transaction.captureSuggestion.createMany({
        data: suggestions.map((suggestion) => ({
          workspaceId,
          captureId,
          ruleId: suggestion.ruleId,
          kind: suggestion.kind,
          recordId: suggestion.kind === 'matches_record' ? suggestion.recordId : null,
          otherCaptureId: suggestion.kind === 'possible_duplicate' ? suggestion.captureId : null,
          reason: suggestion.reason,
          createdAt: this.clock.now(),
        })),
        skipDuplicates: true,
      });
    });
  }
}
