'use client';

import { isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { Calendar } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DayStrip, type DayStripEntry } from '@/components/ui/day-strip';
import { HistoryTimeline, type HistoryEntry } from '@/components/ui/history-timeline';
import { MonthGrid } from '@/components/ui/month-grid';
import { SectionCard } from '@/components/ui/section-card';
import { toast } from '@/lib/toast';
import { useDayWording } from '@/components/ui/use-day-wording';
import { KitDemo, KitSection } from './kit-parts';

/** Invented dates, fixed so the kit looks the same every day: Sunday 6 December 2026. */
const TODAY: CalendarDate = { year: 2026, month: 12, day: 6 };
const INITIALLY_SELECTED: CalendarDate = { year: 2026, month: 12, day: 14 };

type EntryKey =
  | 'keyCouncil'
  | 'keyGym'
  | 'eventNetflix'
  | 'eventDentist'
  | 'keyPassport'
  | 'keyCarInsurance'
  | 'eventBoiler'
  | 'keySpotify';

const GRID_ENTRIES: readonly (Omit<DayStripEntry, 'label'> & { readonly key: EntryKey })[] = [
  { date: '2026-12-03', kind: 'keyDate', module: 'finance', key: 'keyCouncil' },
  { date: '2026-12-08', kind: 'keyDate', module: 'home', key: 'keyGym' },
  { date: '2026-12-09', kind: 'event', module: 'subscriptions', key: 'eventNetflix' },
  { date: '2026-12-12', kind: 'event', module: 'social', key: 'eventDentist' },
  { date: '2026-12-14', kind: 'keyDate', module: 'documents', key: 'keyPassport' },
  { date: '2026-12-18', kind: 'keyDate', module: 'finance', key: 'keyCarInsurance' },
  { date: '2026-12-22', kind: 'event', module: 'home', key: 'eventBoiler' },
  { date: '2026-12-28', kind: 'keyDate', module: 'subscriptions', key: 'keySpotify' },
];

export function TimeSection() {
  const t = useTranslations('designKit.time');
  const tActions = useTranslations('designKit.actions');
  const wording = useDayWording();
  const [selected, setSelected] = useState<CalendarDate>(INITIALLY_SELECTED);
  const [busySelected, setBusySelected] = useState<CalendarDate | undefined>(undefined);

  const gridEntries: readonly DayStripEntry[] = GRID_ENTRIES.map(({ key, ...entry }) => ({
    ...entry,
    label: t(key),
  }));
  const stripEntries: readonly DayStripEntry[] = [
    { date: '2026-12-08', kind: 'keyDate', module: 'documents', label: t('stripEntry1') },
    { date: '2026-12-09', kind: 'event', module: 'subscriptions', label: t('stripEntry2') },
    { date: '2026-12-12', kind: 'event', module: 'subscriptions', label: t('stripEntry3') },
    { date: '2026-12-14', kind: 'keyDate', module: 'documents', label: t('stripEntry1') },
    { date: '2026-12-18', kind: 'keyDate', module: 'finance', label: t('stripEntry4') },
  ];
  const busyEntries: readonly DayStripEntry[] = [
    { date: '2027-02-03', kind: 'keyDate', module: 'finance', label: t('busyA') },
    { date: '2027-02-03', kind: 'keyDate', module: 'subscriptions', label: t('busyB') },
    { date: '2027-02-03', kind: 'keyDate', module: 'home', label: t('busyC') },
    { date: '2027-02-03', kind: 'event', module: 'social', label: t('busyD') },
    { date: '2027-02-17', kind: 'event', module: 'travel', label: t('eventDentist') },
  ];

  const undoable = (
    action: string,
    subject: string,
    detail: string,
    time: string,
  ): HistoryEntry => ({
    id: `${action}-${subject}`,
    actor: 'omniva',
    action,
    subject,
    detail,
    time,
    onUndo: () => toast(tActions('toastUndone')),
  });
  const pageEntries: readonly HistoryEntry[] = [
    undoable(t('historyRenewal'), t('historySpotify'), t('historyRenewalDetail'), t('when0912')),
    {
      id: 'changed-car',
      actor: 'you',
      action: t('historyChanged'),
      subject: t('historyCarInsurance'),
      detail: t('historyPrice'),
      time: t('when0840'),
    },
  ];
  const compactEntries: readonly HistoryEntry[] = [
    {
      id: 'c-renewal',
      actor: 'omniva',
      action: t('historyRenewal'),
      subject: t('historySpotify'),
      detail: t('historyRenewalDetail'),
      time: t('whenTwoHours'),
      onUndo: () => toast(tActions('toastUndone')),
    },
    {
      id: 'c-added',
      actor: 'you',
      action: t('historyAdded'),
      subject: t('historyCorolla'),
      time: t('whenYesterday'),
    },
    {
      id: 'c-attached',
      actor: 'you',
      action: t('historyAttached'),
      subject: t('historyPassport'),
      time: t('whenYesterday'),
    },
  ];
  const lineEntries: readonly HistoryEntry[] = [
    {
      id: 'l-edited',
      actor: 'you',
      action: t('historyEdited'),
      detail: t('historyMileage'),
      time: t('whenTodayMorning'),
    },
    {
      id: 'l-attached',
      actor: 'you',
      action: t('historyFileAttached'),
      time: t('whenYesterdayLower'),
    },
    { id: 'l-created', actor: 'you', action: t('historyCreated'), time: t('whenYesterdayLower') },
  ];

  return (
    <KitSection name="time">
      <KitDemo title={t('strip')} note={t('stripNote')} className="grid">
        <SectionCard title={t('stripCardTitle')} icon={Calendar} className="w-[400px] max-w-full">
          <DayStrip
            start={TODAY}
            entries={stripEntries}
            label={t('stripLabel')}
            dayName={wording.fullDay}
            hrefFor={(day) => `#kit-day-${day}`}
          />
        </SectionCard>
      </KitDemo>
      <KitDemo title={t('grid')} note={t('gridNote')} className="grid">
        <div className="grid gap-3">
          <MonthGrid
            year={2026}
            month={12}
            today={TODAY}
            selected={selected}
            entries={gridEntries}
            onSelect={setSelected}
            className="max-w-[772px]"
          />
          <p role="status" className="text-secondary text-muted-foreground">
            {t('gridSelected', { date: wording.fullDay(isoDayOf(selected)) })}
          </p>
        </div>
      </KitDemo>
      <KitDemo title={t('gridBusy')} note={t('gridBusyNote')} className="grid">
        <MonthGrid
          year={2027}
          month={2}
          today={TODAY}
          selected={busySelected}
          entries={busyEntries}
          onSelect={setBusySelected}
          className="max-w-[772px]"
        />
      </KitDemo>
      <KitDemo title={t('timeline')} className="grid gap-8">
        <div className="grid gap-3">
          <h4 className="text-label">{t('timelinePage')}</h4>
          <SectionCard title={t('timelineToday')} className="gap-1">
            <HistoryTimeline entries={pageEntries} />
          </SectionCard>
        </div>
        <div className="grid max-w-[672px] gap-3">
          <h4 className="text-label">{t('timelineCompact')}</h4>
          <SectionCard title={t('timelineToday')}>
            <HistoryTimeline entries={compactEntries} look="compact" />
          </SectionCard>
        </div>
        <div className="grid max-w-[712px] gap-3">
          <h4 className="text-label">{t('timelineLines')}</h4>
          <SectionCard title={t('timelineToday')}>
            <HistoryTimeline entries={lineEntries} look="lines" />
          </SectionCard>
        </div>
      </KitDemo>
    </KitSection>
  );
}
