'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  UndoRefusedError,
  useActivityTimeline,
  useUndoAutomaticChange,
} from '@/components/activity/activity-queries';
import { useCurrentSession } from '@/components/app/use-current-session';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import {
  HistoryTimeline,
  type HistoryActor,
  type HistoryEntry,
} from '@/components/ui/history-timeline';
import { useWhenWords } from '@/components/ui/use-when-words';
import { toast } from '@/lib/toast';
import { ACTIVITY_PATH, recordPath } from '@/lib/routes';
import type { TimelineEntry } from '@omniva/schemas';
import { useWorkspaceToday } from './use-workspace-today';

/** How many of the latest changes the Overview shows (frontend plan §4); Activity has the rest. */
const CHANGES_SHOWN = 3;

/**
 * What changed lately (spec I124, K132–K135; frontend plan §4): the last three changes on the
 * Activity Timeline, with who made each and when, and Undo on what Omniva did on its own.
 */
export function WhatChanged() {
  const t = useTranslations('overview.recent');
  const timeline = useActivityTimeline({ limit: CHANGES_SHOWN });
  const { data: session } = useCurrentSession();
  const entries = useWhatChangedEntries(timeline.data ?? [], session?.user.id);
  return (
    <SectionCard
      title={t('heading')}
      icon={History}
      action={
        <Link
          href={ACTIVITY_PATH}
          className="text-primary-text font-bold underline underline-offset-2"
        >
          {t('seeAll')}
        </Link>
      }
    >
      {timeline.data === undefined || session === undefined ? (
        <QueryStatus isError={timeline.isError} shape="rows" />
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <HistoryTimeline entries={entries} look="compact" className="-my-1.5" />
      )}
    </SectionCard>
  );
}

function useWhatChangedEntries(
  timeline: readonly TimelineEntry[],
  currentUserId: string | undefined,
): readonly HistoryEntry[] {
  const t = useTranslations('activity');
  const recent = useTranslations('overview.recent');
  const { now, timeZone } = useWorkspaceToday();
  const whenWords = useWhenWords(now, timeZone);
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
      actor: actorOf(entry.actorUserId, currentUserId),
      action,
      ...(subject !== undefined && { subject }),
      ...(entry.recordId !== null &&
        entry.recordTitle !== null && {
          subjectHref: recordPath(entry.recordId),
        }),
      time: whenWords(entry.occurredAt),
      ...(onUndo !== undefined && { onUndo }),
    };
  });
}

function actorOf(actorUserId: string | null, currentUserId: string | undefined): HistoryActor {
  if (actorUserId === null) return 'omniva';
  return actorUserId === currentUserId ? 'you' : 'member';
}
