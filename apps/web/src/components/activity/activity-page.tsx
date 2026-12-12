'use client';

import type { CalendarDate, TimelineEntry } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { HistoryTimeline, type HistoryEntry } from '@/components/ui/history-timeline';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useActivityTimeline } from './activity-queries';
import { groupByDay, relativeDay, type DayOfChanges } from './group-by-day';
import { useHistoryEntries } from './use-history-entries';

/** The Activity Timeline (spec K132–K135): what changed, by whom, with Omniva's changes undoable. */
export function ActivityPage() {
  const t = useTranslations('activity');
  const timeline = useActivityTimeline();
  const workspaceToday = useWorkspaceToday();
  const entries = timeline.data;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
      <PageHeader title={t('heading')} description={t('intro')} />
      {entries === undefined || !workspaceToday.isReady ? (
        <QueryStatus
          isError={timeline.isError}
          shape="rows"
          loadingLabel={t('loading')}
          errorMessage={t('unavailable')}
        />
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <Days entries={entries} timeZone={workspaceToday.timeZone} today={workspaceToday.today} />
      )}
      <p className="bg-paper-raised border-outline text-secondary text-muted-foreground shadow-card rounded-[22px] border-2 p-[18px]">
        {t('footer')}
      </p>
    </div>
  );
}

/** Every day with changes, newest first, each its own card. */
function Days({
  entries,
  timeZone,
  today,
}: {
  readonly entries: readonly TimelineEntry[];
  readonly timeZone: string;
  readonly today: CalendarDate;
}) {
  const days = groupByDay(entries, timeZone);
  const dayWording = useDayWording(today);
  const timeOf = (instant: string): string => dayWording.time(instant, timeZone);
  const history = useHistoryEntries(entries, timeOf);
  return (
    <>
      {days.map((day) => (
        <DayCard
          key={day.day}
          day={day}
          today={today}
          timeZone={timeZone}
          history={history.filter((entry) => day.entries.some(({ id }) => id === entry.id))}
        />
      ))}
    </>
  );
}

function DayCard({
  day,
  today,
  timeZone,
  history,
}: {
  readonly day: DayOfChanges;
  readonly today: CalendarDate;
  readonly timeZone: string;
  readonly history: readonly HistoryEntry[];
}) {
  const t = useTranslations('activity.day');
  const dayWording = useDayWording(today);
  const kind = relativeDay(day.day, today);
  const title =
    kind === 'date'
      ? dayWording.dateLine(new Date(day.entries[0]?.occurredAt ?? day.day), timeZone)
      : t(kind);
  return (
    <SectionCard title={title}>
      <HistoryTimeline entries={history} label={title} className="-my-2.5" />
    </SectionCard>
  );
}
