'use client';

import type { Occurrence, RecordView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { LinkButton } from '@/components/ui/link-button';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { toast } from '@/lib/toast';
import { useReminderAction } from './key-date-queries';
import { useRecordOccurrences } from './record-occurrences-queries';

/**
 * Under a Key date on the record page: "Snoozed until 15 Dec" while a snooze holds its reminder
 * back, with a way to bring it back. Nothing shows for a reminder that is not snoozed.
 */
export function SnoozedReminderNote({
  record,
  field,
  label,
}: {
  readonly record: RecordView;
  readonly field: string;
  /** The date's name, so the button says which date it brings back. */
  readonly label: string;
}) {
  const occurrences = useRecordOccurrences(record.id);
  const snoozed = occurrences.data?.find(
    ({ fieldKey, snoozedUntil }) => fieldKey === field && snoozedUntil !== null,
  );
  if (snoozed?.snoozedUntil == null) return null;
  return (
    <SnoozedUntil
      record={record}
      occurrence={snoozed}
      snoozedUntil={snoozed.snoozedUntil}
      label={label}
    />
  );
}

function SnoozedUntil({
  record,
  occurrence,
  snoozedUntil,
  label,
}: {
  readonly record: RecordView;
  readonly occurrence: Occurrence;
  readonly snoozedUntil: string;
  readonly label: string;
}) {
  const t = useTranslations('keyDates.page');
  const tAttention = useTranslations('keyDates.attention');
  const { today } = useWorkspaceToday();
  const dates = useDayWording(today);
  const action = useReminderAction({
    recordId: record.id,
    fieldKey: occurrence.fieldKey,
    date: occurrence.date,
    precision: occurrence.precision,
  });

  // Awaited rather than given callbacks, since bringing it back removes this note.
  function bringBack(): void {
    action.mutateAsync('open').then(
      () => {
        toast(tAttention('notedReopened', { title: record.title }), {
          onUndo: () => {
            action.mutateAsync({ snoozedUntil }).catch(() => {
              toast(tAttention('undoFailed'));
            });
          },
        });
      },
      () => {
        toast(tAttention('actionFailed'));
      },
    );
  }

  return (
    <p className="text-secondary text-muted-foreground print:hidden">
      {t('snoozedUntil', { date: dates.short(snoozedUntil) })}{' '}
      <LinkButton
        size="inline"
        disabled={action.isPending}
        aria-label={t('bringBackFor', { field: label })}
        onClick={bringBack}
      >
        {t('bringBack')}
      </LinkButton>
    </p>
  );
}
