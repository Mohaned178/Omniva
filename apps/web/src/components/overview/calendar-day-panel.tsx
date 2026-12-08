import type { CalendarDate, CalendarEntry } from '@omniva/schemas';
import { Calendar } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { SectionCard } from '@/components/ui/section-card';
import { areaInk } from '@/lib/modules';
import { recordPath } from '@/lib/routes';
import { useCalendarWords } from './use-calendar-words';

/**
 * The selected day (Figma "Selected day"): its date, how many items it holds, and a card for
 * each: Event or Key date, its title, when it is reminded, and a link to the record. A Key
 * date's card takes its area's wash; an Event's is white. An empty day says so kindly.
 */
export function CalendarDayPanel({
  day,
  entries,
}: {
  readonly day: CalendarDate;
  readonly entries: readonly CalendarEntry[];
}) {
  const t = useTranslations('calendar');
  const format = useFormatter();
  const date = new Date(Date.UTC(day.year, day.month - 1, day.day));
  const heading = t('panelDay', {
    weekday: format.dateTime(date, { weekday: 'short', timeZone: 'UTC' }),
    day: day.day,
    month: format.dateTime(date, { month: 'long', timeZone: 'UTC' }),
  });
  return (
    <SectionCard
      title={heading}
      icon={Calendar}
      description={t('itemCount', { count: entries.length })}
      className="gap-3.5"
      aria-live="polite"
    >
      {entries.length === 0 ? (
        <p className="text-body">{t('nothingToday')}</p>
      ) : (
        <ul className="grid gap-3.5">
          {entries.map((entry) => (
            <PanelEntry key={`${entry.recordId}-${entry.fieldKey}`} entry={entry} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function PanelEntry({ entry }: { readonly entry: CalendarEntry }) {
  const t = useTranslations('calendar');
  const words = useCalendarWords();
  const isEvent = entry.kind === 'event';
  return (
    <li
      data-kind={entry.kind}
      className="border-outline shadow-row grid gap-1.5 rounded-[14px] border-2 p-3.5"
      style={{ background: isEvent ? 'var(--card)' : areaInk(entry.module, 'tint') }}
    >
      <p
        className="text-eyebrow font-extrabold tracking-[0.1em] uppercase"
        style={{ color: areaInk(entry.module, 'deep') }}
      >
        {t(isEvent ? 'event' : 'keyDate')}
      </p>
      <p className="text-label">{words.title(entry)}</p>
      <p className="text-secondary text-muted-foreground">{words.panelDetail(entry)}</p>
      <Link
        href={recordPath(entry.recordId)}
        aria-label={t('openRecordNamed', { title: entry.recordTitle })}
        className="text-label text-primary-text -my-[13px] inline-flex min-h-11 items-center self-start underline-offset-2 hover:underline"
      >
        {t('openRecord')}
      </Link>
    </li>
  );
}
