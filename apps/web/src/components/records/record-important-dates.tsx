'use client';

import { parseDateValue } from '@omniva/domain-rules';
import { reminderRulesFor, type RecordView, type TypeDefinition } from '@omniva/schemas';
import { CalendarDays } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SnoozedReminderNote } from '@/components/key-dates/snoozed-reminder-note';
import { useKeyDateWords } from '@/components/key-dates/use-key-date-words';
import { SectionCard } from '@/components/ui/section-card';
import { StatusPill } from '@/components/ui/status-pill';
import { editRecordPath } from '@/lib/routes';
import { useRecordDateText } from './use-record-date-text';
import { useTypeWording } from './use-type-wording';

const DAYS_PER_WEEK = 7;

/** The id the Jump to chips lead to. */
export const IMPORTANT_DATES_ID = 'record-important-dates';

/**
 * A record's Key dates as tiles, each said in plain words so a mistake shows at once (spec
 * D46): what it is, the day, when the reminder comes and how far away it is. A date that is not
 * known yet says so and leads to where it can be added.
 */
export function RecordImportantDates({
  record,
  type,
  heading,
  labels,
  extraTiles,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
  /** The card's title and Jump to chip where the Type words them itself (a Trip's "Dates"). */
  readonly heading?: string;
  /** The tiles' labels where the Type words them itself, by field. */
  readonly labels?: Readonly<Record<string, string>>;
  /** Tiles of the Type's own after the Key dates (a Trip's "Documents valid until"). */
  readonly extraTiles?: ReactNode;
}) {
  const t = useTranslations('keyDates.page');
  const fields = type?.keyDateFields ?? [];
  if (fields.length === 0) return null;

  return (
    <SectionCard
      id={IMPORTANT_DATES_ID}
      title={heading ?? t('heading')}
      icon={CalendarDays}
      className="scroll-mt-6"
    >
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
        {fields.map((field) => (
          <DateTile
            key={field}
            record={record}
            field={field}
            {...(labels?.[field] !== undefined && { label: labels[field] })}
          />
        ))}
        {extraTiles}
      </ul>
    </SectionCard>
  );
}

/** A tile of a card of dates: what it is, the day, a line under it and a pill. */
export function InfoTile({
  label,
  value,
  note,
  pill,
}: {
  readonly label: string;
  readonly value: string;
  readonly note: string;
  readonly pill: ReactNode;
}) {
  return (
    <li className="bg-paper-raised border-border flex flex-col items-start gap-1.5 rounded-2xl border-2 p-4">
      <span className="text-eyebrow text-faint-foreground uppercase">{label}</span>
      <span className="font-display text-card-title">{value}</span>
      <span className="text-secondary text-muted-foreground">{note}</span>
      {pill}
    </li>
  );
}

type Knowledge = 'known' | 'monthOnly' | 'unknown';

function knowledgeOf(value: string | undefined): Knowledge {
  if (value === undefined) return 'unknown';
  const precision = parseDateValue(value)?.precision;
  if (precision === 'missing') return 'unknown';
  return precision === 'month' ? 'monthOnly' : 'known';
}

function DateTile({
  record,
  field,
  label: givenLabel,
}: {
  readonly record: RecordView;
  readonly field: string;
  readonly label?: string;
}) {
  const t = useTranslations('keyDates.page');
  const wording = useTypeWording();
  const dateText = useRecordDateText();
  const words = useKeyDateWords();
  const raw = record.fields[field];
  const value = typeof raw === 'string' ? raw : undefined;
  const knowledge = knowledgeOf(value);
  const label = givenLabel ?? wording.fieldLabel(record.typeKey, field);

  return (
    <li className="bg-paper-raised border-border flex flex-col items-start gap-1.5 rounded-2xl border-2 p-4">
      <span className="text-eyebrow text-faint-foreground uppercase">{label}</span>
      <span className="font-display text-card-title">
        {value === undefined || knowledge === 'unknown' ? t('notSet') : dateText(value)}
      </span>
      {knowledge === 'unknown' ? null : (
        <span className="text-secondary text-muted-foreground">
          {knowledge === 'monthOnly' ? (
            t('monthOnly')
          ) : (
            <ReminderSummary record={record} field={field} />
          )}
        </span>
      )}
      {knowledge === 'known' && value !== undefined ? (
        <StatusPill tone="quiet" icon={CalendarDays}>
          {words(value)}
        </StatusPill>
      ) : (
        <Link
          href={editRecordPath(record.id)}
          aria-label={t(knowledge === 'monthOnly' ? 'addDayFor' : 'addDateFor', { field: label })}
          className="rounded-full print:hidden"
        >
          <StatusPill tone="quiet" icon={CalendarDays}>
            {t(knowledge === 'monthOnly' ? 'addDay' : 'addDate')}
          </StatusPill>
        </Link>
      )}
      {knowledge === 'unknown' ? null : (
        <SnoozedReminderNote record={record} field={field} label={label} />
      )}
    </li>
  );
}

/** When the date's reminders come, so nothing happens behind the user's back (spec D47). */
function ReminderSummary({
  record,
  field,
}: {
  readonly record: RecordView;
  readonly field: string;
}) {
  const t = useTranslations('keyDates.reminder');
  const format = useFormatter();
  const lead = reminderRulesFor(record.reminderRules, field)
    .map(({ daysBefore }) => daysBefore)
    .sort((a, b) => b - a);
  if (lead.length === 0) return t('none');
  const inWords = (days: number): string =>
    days > 0 && days % DAYS_PER_WEEK === 0
      ? t('leadWeeks', { count: days / DAYS_PER_WEEK })
      : t('lead', { count: days });
  return t('summary', { when: format.list(lead.map(inWords)) });
}
