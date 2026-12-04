import { Injectable } from '@nestjs/common';
import {
  addCalendarDays,
  digestLookaheadDays,
  MAX_CONNECTION_SUGGESTIONS,
  MAX_ENTRIES_PER_SECTION,
  type DigestCadence,
} from '@omniva/domain-rules';
import type {
  CalendarDate,
  DigestConnectionSuggestion,
  DigestKeyDateEntry,
  KeyDateAttentionItem,
} from '@omniva/schemas';
import { InboxSize } from '../../capture/inbox-size.js';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { KeyDateReader } from '../../records/key-dates/key-date-reader.js';
import { ConnectionSuggestionRules } from '../../records/links/connection-suggestion-rules.js';
import { UnconnectedRecords } from '../../records/links/unconnected-records.js';
import { AttentionList } from '../../reminders/attention-list.js';
import { WorkspaceToday } from '../../reminders/workspace-today.js';
import type { DigestContent } from './digest-content.js';
import { DIGEST_INSIGHT_RULES } from './digest-insights.js';

/** How far ahead a keep-or-cancel decision is worth raising: a renewal or a trial ending. */
const DECISION_LOOKAHEAD_DAYS = 30;
const MILLISECONDS_PER_DAY = 86_400_000;

/** What the user chose to have in the digest. */
export interface DigestChoices {
  readonly cadence: DigestCadence;
  readonly suggestsConnections: boolean;
}

/**
 * Works out what a workspace's digest says right now (spec E60): what is coming up, the
 * decisions before renewals, the Inbox, at most two connection suggestions and one insight.
 * Every part reads what records already hold (ADR 0008), through the interface of the module
 * that owns it; nothing here is kept but what the caller records.
 */
@Injectable()
export class DigestContents {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly attentionList: AttentionList,
    private readonly keyDates: KeyDateReader,
    private readonly inbox: InboxSize,
    private readonly suggestionRules: ConnectionSuggestionRules,
    private readonly unconnected: UnconnectedRecords,
    private readonly workspaceToday: WorkspaceToday,
    private readonly clock: Clock,
  ) {}

  async of(workspaceId: string, choices: DigestChoices): Promise<DigestContent> {
    const today = await this.workspaceToday.of(workspaceId);
    const { upcoming } = await this.attentionList.list({ workspaceId });
    return this.database.$scopedTransaction({ workspaceId }, async (transaction) => {
      const decidable = await this.decidableDates(transaction, workspaceId, today);
      const isDecision = (item: KeyDateAttentionItem) =>
        decidable.has(keyOf(item)) &&
        item.daysUntil >= 0 &&
        item.daysUntil <= DECISION_LOOKAHEAD_DAYS;
      const decisions = upcoming.filter(isDecision);
      // A reminder that waits for the digest stays in it however far off its date is, until
      // the user handles it (spec D52); the rest come up within the digest's own period.
      const lookahead = digestLookaheadDays(choices.cadence);
      const comingUp = upcoming.filter(
        (item) =>
          !isDecision(item) && (item.daysUntil <= lookahead || item.remindedVia === 'digest'),
      );
      return {
        comingUp: comingUp.slice(0, MAX_ENTRIES_PER_SECTION).map(entryOf),
        decisions: decisions.slice(0, MAX_ENTRIES_PER_SECTION).map(entryOf),
        inboxCaptures: await this.inbox.of(transaction, workspaceId),
        connectionSuggestions: choices.suggestsConnections
          ? await this.connectionSuggestions(transaction, workspaceId, lookahead)
          : [],
        insight: await this.insight(transaction, workspaceId, today),
        leftOut: {
          comingUp: Math.max(0, comingUp.length - MAX_ENTRIES_PER_SECTION),
          decisions: Math.max(0, decisions.length - MAX_ENTRIES_PER_SECTION),
        },
      };
    });
  }

  /** The Key dates of commitments still in use that fall in the decision window. */
  private async decidableDates(
    transaction: DatabaseTransaction,
    workspaceId: string,
    today: CalendarDate,
  ): Promise<ReadonlySet<string>> {
    const dated = await this.keyDates.datedWithin(transaction, workspaceId, {
      from: today,
      to: addCalendarDays(today, DECISION_LOOKAHEAD_DAYS),
      block: 'obligation',
      lifecycleState: 'active',
    });
    return new Set(dated.map(keyOf));
  }

  /** Records created in the digest's period that a rule would ask the user to connect. */
  private async connectionSuggestions(
    transaction: DatabaseTransaction,
    workspaceId: string,
    lookaheadDays: number,
  ): Promise<DigestConnectionSuggestion[]> {
    const createdSince = new Date(
      this.clock.now().getTime() - lookaheadDays * MILLISECONDS_PER_DAY,
    );
    const suggestions: DigestConnectionSuggestion[] = [];
    for (const rule of this.suggestionRules.all()) {
      for (const record of await this.unconnected.forRule(
        transaction,
        workspaceId,
        rule,
        createdSince,
      )) {
        if (suggestions.some(({ recordId }) => recordId === record.id)) continue;
        suggestions.push({
          recordId: record.id,
          recordTitle: record.title,
          ruleId: rule.id,
          relationship: rule.relationship,
        });
        if (suggestions.length === MAX_CONNECTION_SUGGESTIONS) return suggestions;
      }
    }
    return suggestions;
  }

  private async insight(
    transaction: DatabaseTransaction,
    workspaceId: string,
    today: CalendarDate,
  ): Promise<string | null> {
    for (const rule of DIGEST_INSIGHT_RULES) {
      const insight = await rule.insight({
        transaction,
        workspaceId,
        today,
        keyDates: this.keyDates,
      });
      if (insight !== undefined) return insight;
    }
    return null;
  }
}

function keyOf({ recordId, fieldKey }: { recordId: string; fieldKey: string }): string {
  return `${recordId}:${fieldKey}`;
}

function entryOf({
  recordId,
  recordTitle,
  fieldKey,
  precision,
  date,
  daysUntil,
}: KeyDateAttentionItem): DigestKeyDateEntry {
  return { recordId, recordTitle, fieldKey, precision, date, daysUntil };
}
