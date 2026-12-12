'use client';

import { History } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useActivityTimeline } from '@/components/activity/activity-queries';
import { useHistoryEntries } from '@/components/activity/use-history-entries';
import { useCurrentSession } from '@/components/app/use-current-session';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { HistoryTimeline } from '@/components/ui/history-timeline';
import { useWhenWords } from '@/components/ui/use-when-words';
import { ACTIVITY_PATH } from '@/lib/routes';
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
  const { now, timeZone } = useWorkspaceToday();
  const whenWords = useWhenWords(now, timeZone);
  const entries = useHistoryEntries(timeline.data ?? [], whenWords);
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
