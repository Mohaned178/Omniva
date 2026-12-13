'use client';

import { parseDateValue } from '@omniva/domain-rules';
import { CalendarDays } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useKeyDateWords } from '@/components/key-dates/use-key-date-words';
import { RecordHeader, type RecordHeaderProps } from '@/components/records/record-header';
import { useTypeWording } from '@/components/records/use-type-wording';
import { buttonClassName } from '@/components/ui/button-styles';
import { StatusPill } from '@/components/ui/status-pill';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useFilesZipUrl } from '@/components/files/record-files';
import { useTripChecks } from './trip-queries';

/** The record header of a Trip (Figma "Record header"): its place, where it stands and its dates. */
export function TripHeader(props: RecordHeaderProps) {
  const { record } = props;
  const t = useTranslations('trips.header');
  const wording = useTypeWording();
  const checks = useTripChecks(record.id).data;
  const zipUrl = useFilesZipUrl(record.id);
  const destination = checks?.destination ?? null;
  const typeName = wording.typeName(record.typeKey);

  return (
    <RecordHeader
      {...props}
      eyebrow={destination === null ? typeName : t('eyebrow', { type: typeName, destination })}
      summary={checks === undefined ? undefined : <TripSummary record={record} checks={checks} />}
      actions={
        <a href={zipUrl} className={buttonClassName('outline', 'print:hidden')}>
          {t('download')}
        </a>
      }
    />
  );
}

function TripSummary({
  record,
  checks,
}: {
  readonly record: RecordHeaderProps['record'];
  readonly checks: NonNullable<ReturnType<typeof useTripChecks>['data']>;
}) {
  const t = useTranslations('trips.header');
  const words = useKeyDateWords();
  const days = useDayWording();
  const startsOn = exactDayOf(record.fields['startsOn']);
  const endsOn = exactDayOf(record.fields['endsOn']);
  const dates =
    startsOn === undefined || endsOn === undefined
      ? undefined
      : t('range', {
          start:
            startsOn.slice(0, 4) === endsOn.slice(0, 4) &&
            startsOn.slice(5, 7) === endsOn.slice(5, 7)
              ? days.weekdayAndDay(startsOn)
              : days.withWeekday(startsOn, {
                  month: 'long',
                  hasYear: startsOn.slice(0, 4) !== endsOn.slice(0, 4),
                }),
          end: days.withWeekday(endsOn, { month: 'long', hasYear: true }),
        });
  const travellers =
    checks.travellers.length === 0
      ? undefined
      : t('travellers', { count: checks.travellers.length });
  const line = [dates, travellers].filter((part) => part !== undefined).join(' · ');

  const statusText =
    checks.status === 'undated'
      ? undefined
      : t(`status.${checks.status}`, {
          when: words((checks.status === 'upcoming' ? startsOn : endsOn) ?? '') ?? '',
        });

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {statusText === undefined ? null : (
        <div className="flex">
          <StatusPill tone="quiet" icon={CalendarDays}>
            {statusText}
          </StatusPill>
        </div>
      )}
      {line === '' ? null : <p>{line}</p>}
    </div>
  );
}

/** A trip's day, when it is one: a month alone or a missing date is not. */
function exactDayOf(value: unknown): string | undefined {
  return typeof value === 'string' && parseDateValue(value)?.precision === 'exact'
    ? value
    : undefined;
}
