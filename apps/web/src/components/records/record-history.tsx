'use client';

import type { ActivityEntry, RecordView } from '@omniva/schemas';
import { History } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { UndoRefusedError, useUndoAutomaticChange } from '@/components/activity/activity-queries';
import { useCurrentSession } from '@/components/app/use-current-session';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { HistoryTimeline, type HistoryEntry } from '@/components/ui/history-timeline';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { toast } from '@/lib/toast';
import { useRecordHistory } from './record-queries';
import { useChangeWording } from './use-change-wording';

/** The id the Jump to chips lead to. */
export const HISTORY_ID = 'record-history';

/** What happened to the record, newest first, with Undo on what Omniva changed by itself while it can still be undone. */
export function RecordHistory({ record }: { readonly record: RecordView }) {
  const t = useTranslations('records.history');
  const history = useRecordHistory(record.id);
  const entries = useHistoryEntries(record, history.data ?? []);

  return (
    <SectionCard id={HISTORY_ID} title={t('heading')} icon={History} className="scroll-mt-6 gap-2">
      {history.data === undefined ? (
        <QueryStatus isError={history.isError} />
      ) : (
        <HistoryTimeline entries={entries} look="lines" label={t('heading')} />
      )}
    </SectionCard>
  );
}

function useHistoryEntries(
  record: RecordView,
  entries: readonly ActivityEntry[],
): readonly HistoryEntry[] {
  const t = useTranslations('records.history');
  const dates = useDayWording();
  const { data: session } = useCurrentSession();
  const { labelOf, valueOf } = useChangeWording(record);
  const { now, timeZone } = useWorkspaceToday();
  const undo = useUndoAutomaticChange();

  /** "today 08:40", "yesterday", or the day. */
  function whenOf(instant: string): string {
    const at = new Date(instant);
    const day = (date: Date): string => dates.dayOf(date, timeZone);
    const yesterday = new Date(now.getTime() - MS_PER_DAY);
    if (day(at) === day(now)) {
      return t('today', { time: dates.time(instant, timeZone) });
    }
    if (day(at) === day(yesterday)) return t('yesterday');
    return day(at);
  }

  function detailOf(entry: ActivityEntry): string | undefined {
    if (entry.changes.length === 0) return undefined;
    return entry.changes
      .map((change) =>
        change.isWithheld === true
          ? t('changeWithheld', { field: labelOf(change.field) })
          : t('change', {
              field: labelOf(change.field),
              before: valueOf(change.field, change.before),
              after: valueOf(change.field, change.after),
            }),
      )
      .join(t('changeSeparator'));
  }

  function undoing(entry: ActivityEntry, change: string): (() => void) | undefined {
    const { automaticChangeId } = entry;
    // The API says whether the undo would be accepted now; no control is shown that would refuse.
    if (automaticChangeId === null || !entry.isUndoable) return undefined;
    return () => {
      void undo.mutateAsync(automaticChangeId).then(
        () => {
          toast(t('undone', { change }));
        },
        (error: unknown) => {
          toast(error instanceof UndoRefusedError ? t('undoRefused') : t('undoError'));
        },
      );
    };
  }

  // The API gives them oldest first; the page reads newest first.
  return [...entries].reverse().map((entry) => {
    // A repeating Task done says the date it moved on to.
    const moved = entry.changes.find(({ field }) => field === 'fields.dueOn');
    const date = moved === undefined ? '' : valueOf(moved.field, moved.after);
    const action = t('action', { action: entry.action, date });
    const detail = detailOf(entry);
    const onUndo = undoing(entry, action);
    return {
      id: entry.id,
      actor:
        entry.actorUserId === null
          ? 'omniva'
          : entry.actorUserId === session?.user.id
            ? 'you'
            : 'member',
      action,
      time: whenOf(entry.occurredAt),
      ...(detail !== undefined && { detail }),
      ...(onUndo !== undefined && { onUndo }),
    };
  });
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
