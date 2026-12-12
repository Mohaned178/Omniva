'use client';

import { CalendarDays } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { RecordImportantDates, InfoTile } from '@/components/records/record-important-dates';
import { useRecordDateText } from '@/components/records/use-record-date-text';
import { StatusPill } from '@/components/ui/status-pill';
import type { RecordView, TypeDefinition } from '@omniva/schemas';
import { useTripChecks } from './trip-queries';

/**
 * A Trip's dates (Figma "Card: Important dates"): when it starts and ends, with their reminders,
 * and the day its travel documents must last to.
 */
export function TripDates({
  record,
  type,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
}) {
  const t = useTranslations('trips.dates');
  const checks = useTripChecks(record.id).data;
  return (
    <RecordImportantDates
      record={record}
      type={type}
      heading={t('heading')}
      labels={{ startsOn: t('starts'), endsOn: t('ends') }}
      extraTiles={
        checks?.documentsValidUntil == null ? null : (
          <DocumentsValidUntil day={checks.documentsValidUntil} months={checks.marginMonths} />
        )
      }
    />
  );
}

function DocumentsValidUntil({ day, months }: { readonly day: string; readonly months: number }) {
  const t = useTranslations('trips.dates');
  const dateText = useRecordDateText();
  return (
    <InfoTile
      label={t('documentsValidUntil')}
      value={dateText(day)}
      note={t('documentsNote', { months })}
      pill={
        <StatusPill tone="quiet" icon={CalendarDays}>
          {t('documentsPill', { months })}
        </StatusPill>
      }
    />
  );
}
