'use client';

import { addCalendarDays, addCalendarMonths, isoDayOf } from '@omniva/domain-rules';
import type { CalendarEntry, LifeModule } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { Circle, Diamond } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { QueryStatus } from '@/components/records/query-status';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { StatusPill } from '@/components/ui/status-pill';
import { Button } from '@/components/ui/button';
import { APP_MODULES } from '@/lib/modules';
import { recordPath } from '@/lib/routes';
import { useCalendar } from './overview-queries';
import { useDayWords } from './use-day-words';

const ALL = '';

interface Month {
  readonly year: number;
  readonly month: number;
}

function thisMonth(): Month {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** The calendar (spec I126): Events and Key dates of one month together, by day. */
export function CalendarPage() {
  const t = useTranslations('calendar');
  const modules = useTranslations('modules');
  const wording = useTypeWording();
  const day = useDayWords();
  const types = useTypes();
  const headingId = useId();
  const moduleId = useId();
  const typeId = useId();
  const [shown, setShown] = useState<Month>(thisMonth);
  const [module, setModule] = useState<LifeModule | typeof ALL>(ALL);
  const [typeKey, setTypeKey] = useState(ALL);

  const firstDay = { ...shown, day: 1 };
  const first = isoDayOf(firstDay);
  const last = isoDayOf(addCalendarDays(addCalendarMonths(firstDay, 1), -1));
  const calendar = useCalendar({
    from: first,
    to: last,
    ...(module !== ALL && { module }),
    ...(typeKey !== ALL && { typeKey }),
  });
  const typeChoices = (types.data ?? []).filter(
    ({ homeModule }) => module === ALL || homeModule === module,
  );

  function move(by: number): void {
    const { year, month } = addCalendarMonths(firstDay, by);
    setShown({ year, month });
  }

  return (
    <section aria-labelledby={headingId} className="space-y-6">
      <h1 id={headingId} className="text-3xl font-semibold">
        {t('heading')}
      </h1>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          className="py-1"
          onClick={() => {
            move(-1);
          }}
        >
          {t('previous')}
        </Button>
        <h2 className="min-w-40 text-center text-xl font-semibold" aria-live="polite">
          {day.month(first)}
        </h2>
        <Button
          variant="outline"
          className="py-1"
          onClick={() => {
            move(1);
          }}
        >
          {t('next')}
        </Button>
        <Button
          variant="outline"
          className="py-1"
          onClick={() => {
            setShown(thisMonth());
          }}
        >
          {t('today')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1">
          <label htmlFor={moduleId} className="block text-sm font-medium">
            {t('filterModule')}
          </label>
          <select
            id={moduleId}
            className="rounded-md border px-2 py-1.5"
            value={module}
            onChange={(event) => {
              setModule(event.target.value as LifeModule | typeof ALL);
              setTypeKey(ALL);
            }}
          >
            <option value={ALL}>{t('all')}</option>
            {APP_MODULES.map((choice) => (
              <option key={choice} value={choice}>
                {modules(choice)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={typeId} className="block text-sm font-medium">
            {t('filterType')}
          </label>
          <select
            id={typeId}
            className="rounded-md border px-2 py-1.5"
            value={typeKey}
            onChange={(event) => {
              setTypeKey(event.target.value);
            }}
          >
            <option value={ALL}>{t('all')}</option>
            {typeChoices.map(({ key }) => (
              <option key={key} value={key}>
                {wording.typeName(key)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {calendar.data === undefined ? (
        <QueryStatus isError={calendar.isError} />
      ) : calendar.data.entries.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <Days entries={calendar.data.entries} />
      )}
    </section>
  );
}

function Days({ entries }: { readonly entries: readonly CalendarEntry[] }) {
  const day = useDayWords();
  const days = [...new Set(entries.map(({ date }) => date))];
  return (
    <div className="space-y-6">
      {days.map((date) => (
        <div key={date} className="space-y-2">
          <h3 className="font-medium">{day.heading(date)}</h3>
          <ul className="space-y-2">
            {entries
              .filter((entry) => entry.date === date)
              .map((entry) => (
                <Entry key={`${entry.recordId}-${entry.fieldKey}-${entry.date}`} entry={entry} />
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** An Event is solid with its time; a Key date is dashed: told apart by more than colour. */
function Entry({ entry }: { readonly entry: CalendarEntry }) {
  const t = useTranslations('calendar');
  const format = useFormatter();
  const wording = useTypeWording();
  const isEvent = entry.kind === 'event';
  return (
    <li
      data-kind={entry.kind}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border-s-4 px-3 py-2 ${
        isEvent
          ? 'border-s-primary bg-muted border-solid'
          : 'border-s-muted-foreground border-dashed'
      }`}
    >
      <StatusPill tone="neutral" icon={isEvent ? Circle : Diamond} iconFill={isEvent}>
        {t(isEvent ? 'event' : 'keyDate')}
      </StatusPill>
      <Link href={recordPath(entry.recordId)} className="font-medium underline">
        {entry.recordTitle}
      </Link>
      <span className="text-muted-foreground text-sm">
        {isEvent ? null : wording.fieldLabel(entry.typeKey, entry.fieldKey)}
        {entry.precision === 'month' ? ` ${t('monthOnly')}` : ''}
        {entry.startsAt !== null && entry.timeZone !== null
          ? format.dateTime(new Date(entry.startsAt), {
              timeStyle: 'short',
              timeZone: entry.timeZone,
            })
          : ''}
      </span>
    </li>
  );
}
