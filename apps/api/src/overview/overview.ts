import { Injectable } from '@nestjs/common';
import {
  addCalendarDays,
  ATTENTION_LOOKAHEAD_DAYS,
  dayNumberOf,
  isoDayOf,
} from '@omniva/domain-rules';
import type {
  AreaCard,
  CalendarDate,
  ExpiringItem,
  OverdueTaskItem,
  Overview,
  RecentChange,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { KeyDateReader, type RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import { RecordSummaries } from '../records/record-summaries.js';
import { TypeCatalog } from '../records/type-catalog.js';
import { AttentionList } from '../reminders/attention-list.js';
import { WorkspaceToday } from '../reminders/workspace-today.js';
import { inUsersOrder } from './area-card-order.js';
import { AreaCards } from './area-cards.js';

const RECENT_CHANGES_SHOWN = 10;
/** How far ahead an area card looks for the next Key date it has coming. */
const AREA_NEXT_KEY_DATE_LOOKAHEAD_DAYS = 365;

/**
 * The Overview (spec I124, I125): what needs attention first, then a card for each area in
 * use, then recent changes. Every part reads what records already hold (ADR 0008); nothing is
 * stored for it but each user's arrangement of the cards.
 */
@Injectable()
export class OverviewOfWorkspace {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly attentionList: AttentionList,
    private readonly keyDates: KeyDateReader,
    private readonly summaries: RecordSummaries,
    private readonly timeline: ActivityTimeline,
    private readonly types: TypeCatalog,
    private readonly areaCards: AreaCards,
    private readonly workspaceToday: WorkspaceToday,
  ) {}

  async of(access: WorkspaceAccess): Promise<Overview> {
    const today = await this.workspaceToday.of(access.workspaceId);
    const { upcoming, missing } = await this.attentionList.list(access);
    return this.database.$scopedTransaction(access, async (transaction) => ({
      attention: {
        upcoming,
        missing,
        overdueTasks: await this.overdueTasks(transaction, access, today),
        expiring: await this.expiringItems(transaction, access, today),
      },
      areas: await this.areas(transaction, access, today),
      recentChanges: await this.recentChanges(transaction, access),
    }));
  }

  /** Open Tasks whose due date has passed, the longest overdue first. */
  private async overdueTasks(
    transaction: DatabaseTransaction,
    { workspaceId }: WorkspaceAccess,
    today: CalendarDate,
  ): Promise<OverdueTaskItem[]> {
    const dated = await this.keyDates.datedWithin(transaction, workspaceId, {
      to: addCalendarDays(today, -1),
      block: 'task',
      lifecycleState: 'open',
    });
    return dated.flatMap((keyDate) =>
      keyDate.date === undefined
        ? []
        : [
            {
              ...pointerTo(keyDate),
              date: isoDayOf(keyDate.date.day),
              daysOverdue: dayNumberOf(today) - dayNumberOf(keyDate.date.day),
            },
          ],
    );
  }

  /** Valid Documents expiring within the attention window, soonest first. */
  private async expiringItems(
    transaction: DatabaseTransaction,
    { workspaceId }: WorkspaceAccess,
    today: CalendarDate,
  ): Promise<ExpiringItem[]> {
    const dated = await this.keyDates.datedWithin(transaction, workspaceId, {
      from: today,
      to: addCalendarDays(today, ATTENTION_LOOKAHEAD_DAYS),
      block: 'document',
      lifecycleState: 'valid',
    });
    return dated.flatMap((keyDate) =>
      keyDate.date === undefined || !this.isExpiryOfItsType(keyDate)
        ? []
        : [
            {
              ...pointerTo(keyDate),
              date: isoDayOf(keyDate.date.day),
              daysUntil: dayNumberOf(keyDate.date.day) - dayNumberOf(today),
            },
          ],
    );
  }

  private isExpiryOfItsType({ fieldKey, record }: RemindableKeyDate): boolean {
    return this.types.find(record.typeKey)?.expiryKeyDateField === fieldKey;
  }

  private async areas(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    today: CalendarDate,
  ): Promise<AreaCard[]> {
    const usage = await this.summaries.areaUsage(transaction, access.workspaceId);
    const coming = await this.keyDates.datedWithin(transaction, access.workspaceId, {
      from: today,
      to: addCalendarDays(today, AREA_NEXT_KEY_DATE_LOOKAHEAD_DAYS),
    });
    const cards = usage.map(({ module, recordCount }) => {
      const next = coming.find(({ record }) => record.homeModule === module);
      return { module, recordCount, nextKeyDate: (next && nextOf(next, today)) ?? null };
    });
    return inUsersOrder(cards, await this.areaCards.arrangementOf(transaction, access));
  }

  private async recentChanges(
    transaction: DatabaseTransaction,
    { workspaceId }: WorkspaceAccess,
  ): Promise<RecentChange[]> {
    const changes = await this.timeline.page(transaction, workspaceId, RECENT_CHANGES_SHOWN);
    const titles = await this.summaries.titlesOf(
      transaction,
      workspaceId,
      changes.flatMap(({ recordId }) => recordId ?? []),
    );
    // The Overview points at records; a Deletion's entry names none.
    return changes.flatMap(({ recordId, action, actorUserId, occurredAt }) => {
      // An import, or a Deletion, is not one record's change, so it is not among those shown here.
      const recordTitle = recordId === null ? undefined : titles.get(recordId);
      if (recordId === null || recordTitle === undefined) return [];
      return [
        {
          recordId,
          recordTitle,
          action,
          isAutomatic: actorUserId === null,
          occurredAt: occurredAt.toISOString(),
        },
      ];
    });
  }
}

function pointerTo({ recordId, fieldKey, record }: RemindableKeyDate) {
  return { recordId, recordTitle: record.title, typeKey: record.typeKey, fieldKey };
}

/** The Key date as an area's next one; undefined for one with no day, which is never next. */
function nextOf(keyDate: RemindableKeyDate, today: CalendarDate) {
  if (keyDate.date === undefined) return undefined;
  return {
    ...pointerTo(keyDate),
    date: isoDayOf(keyDate.date.day),
    daysUntil: dayNumberOf(keyDate.date.day) - dayNumberOf(today),
  };
}
