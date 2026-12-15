import type { TimelineEntry } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useCurrentSession } from '@/components/app/use-current-session';
import type { HistoryActor, HistoryEntry } from '@/components/ui/history-timeline';
import { toast } from '@/lib/toast';
import { recordPath } from '@/lib/routes';
import { UndoRefusedError, useUndoAutomaticChange, useUndoImport } from './activity-queries';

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
  const undoImport = useUndoImport();

  /** An import's Undo, which asks first and says how many records will go. */
  function undoingImport(entry: TimelineEntry): Pick<HistoryEntry, 'onUndo' | 'confirmUndo'> {
    const { importBatchId } = entry;
    if (!entry.isUndoable || importBatchId === null) return {};
    const count = entry.importedCount ?? 0;
    return {
      onUndo: () => {
        void undoImport.mutateAsync(importBatchId).then(
          () => {
            toast(t('undoImportDone', { count }));
          },
          (error: unknown) => {
            toast(error instanceof UndoRefusedError ? t('undoImportFailed') : recent('undoError'));
          },
        );
      },
      confirmUndo: {
        title: t('undoImportTitle'),
        description: t('undoImportDescription', { count }),
        confirm: t('undoImportConfirm'),
      },
    };
  }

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
    const importUndo = undoingImport(entry);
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
      ...importUndo,
      ...(entry.action === 'imported' && entry.isUndone && { isUndone: true }),
    };
  });
}

function actorOf(actorUserId: string | null, currentUserId: string | undefined): HistoryActor {
  if (actorUserId === null) return 'omniva';
  return actorUserId === currentUserId ? 'you' : 'member';
}
