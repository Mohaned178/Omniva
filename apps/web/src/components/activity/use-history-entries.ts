import type { TimelineEntry } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useCurrentSession } from '@/components/app/use-current-session';
import type { HistoryActor, HistoryEntry } from '@/components/ui/history-timeline';
import { toast } from '@/lib/toast';
import { recordPath } from '@/lib/routes';
import { UndoRefusedError, useUndoAutomaticChange } from './activity-queries';

/**
 * The Activity Timeline's entries as the shared history list shows them: what was done, to what,
 * by whom, and, on what Omniva did on its own and nothing has changed since, an Undo that answers
 * in a message ("Undone: ...", or that the change can no longer be undone). `timeOf` words the
 * time for where the list shows ("09:12" under a day, "2 hours ago" on the Overview).
 */
export function useHistoryEntries(
  timeline: readonly TimelineEntry[],
  timeOf: (instant: string) => string,
): readonly HistoryEntry[] {
  const t = useTranslations('activity');
  const recent = useTranslations('overview.recent');
  const { data: session } = useCurrentSession();
  const undo = useUndoAutomaticChange();

  function undoing(entry: TimelineEntry, change: string): (() => void) | undefined {
    const { automaticChangeId } = entry;
    if (!entry.isUndoable || automaticChangeId === null) return undefined;
    return () => {
      void undo.mutateAsync(automaticChangeId).then(
        () => {
          toast(recent('undone', { change }));
        },
        (error: unknown) => {
          toast(error instanceof UndoRefusedError ? t('undoFailed') : recent('undoError'));
        },
      );
    };
  }

  /** What the change was made to: the record, an import's size, or nothing for a deleted record. */
  function subjectOf(entry: TimelineEntry): string | undefined {
    if (entry.recordId !== null) return entry.recordTitle ?? undefined;
    if (entry.importBatchId !== null)
      return t('importedCount', { count: entry.importedCount ?? 0 });
    return undefined;
  }

  return timeline.map((entry) => {
    const subject = subjectOf(entry);
    const action = t(`action.${entry.action}`);
    const change = subject === undefined ? action : `${action} ${subject}`;
    const onUndo = undoing(entry, change);
    return {
      id: entry.id,
      actor: actorOf(entry.actorUserId, session?.user.id),
      action,
      ...(subject !== undefined && { subject }),
      ...(entry.recordId !== null &&
        entry.recordTitle !== null && {
          subjectHref: recordPath(entry.recordId),
        }),
      time: timeOf(entry.occurredAt),
      ...(onUndo !== undefined && { onUndo }),
    };
  });
}

function actorOf(actorUserId: string | null, currentUserId: string | undefined): HistoryActor {
  if (actorUserId === null) return 'omniva';
  return actorUserId === currentUserId ? 'you' : 'member';
}
