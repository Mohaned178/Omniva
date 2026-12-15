'use client';

import { daysUntil, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, TypeDefinition } from '@omniva/schemas';
import { Clock, Eye } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useFormContext, useWatch } from 'react-hook-form';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useCycleWords } from '@/components/recurring/use-cycle-words';
import { AreaTile } from '@/components/ui/area-mark';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { CAPTURE_PATH } from '@/lib/routes';
import { previewFactsOf, type RecordPreviewFacts } from './record-preview';
import type { RecordFormValues } from './record-form-schema';
import { useTypeWording } from './use-type-wording';

/**
 * How the record will look in a list, and where it will show up, read from what is typed so
 * far (Figma "Card: Preview"). It makes nothing until the form is saved.
 */
export function RecordPreviewCard({ type }: { readonly type: TypeDefinition }) {
  const { control } = useFormContext<RecordFormValues>();
  const values = useWatch({ control });
  const t = useTranslations('records.form.preview');
  const row = useTranslations('areaList.row');
  const area = useTranslations('modulesShort')(type.homeModule);
  const wording = useTypeWording();
  const money = useTidyMoneyFormat();
  const cycleWords = useCycleWords();
  const days = useDayWording();
  const { today } = useWorkspaceToday();
  const facts = previewFactsOf(type, values);
  const title = facts.title === '' ? t('untitled') : facts.title;

  const details = [
    ...(facts.price === undefined
      ? []
      : [
          facts.cycle === undefined
            ? money(facts.price.minorUnits, facts.price.currency)
            : row('price', {
                amount: money(facts.price.minorUnits, facts.price.currency),
                cycle: cycleWords(facts.cycle),
              }),
        ]),
    ...(facts.reminderDaysBefore === undefined || facts.day === undefined
      ? []
      : [row('reminder', { count: facts.reminderDaysBefore })]),
  ];

  return (
    <SectionCard title={t('title')} icon={Eye} className="gap-2.5">
      <div
        data-slot="preview-row"
        className="bg-card border-outline shadow-row flex items-center gap-3.5 rounded-[14px] border-2 px-4 py-3"
      >
        <AreaTile module={type.homeModule} letter={title} className="size-10 text-lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body truncate font-bold leading-[1.27]">{title}</span>
          <span className="text-secondary text-muted-foreground">
            {details.length === 0 ? wording.typeName(type.key) : details.join(' · ')}
          </span>
        </span>
      </div>
      <p className="text-secondary text-muted-foreground" aria-live="polite">
        {noteOf(facts, today, {
          noDates: t('noDates', { area }),
          noDate: t('noDate'),
          monthOnly: t('monthOnly'),
          noReminder: t('noReminder'),
          reminderPassed: t('reminderPassed'),
          withDate: (day) => t('withDate', { day: days.fullDay(isoDayOf(day)) }),
        })}
      </p>
    </SectionCard>
  );
}

interface NoteWords {
  readonly noDates: string;
  readonly noDate: string;
  readonly monthOnly: string;
  readonly noReminder: string;
  readonly reminderPassed: string;
  readonly withDate: (day: NonNullable<RecordPreviewFacts['day']>) => string;
}

/** The sentence under the row: where the record will show and when it will remind. */
function noteOf(facts: RecordPreviewFacts, today: CalendarDate, words: NoteWords): string {
  if (!facts.hasKeyDates) return words.noDates;
  if (facts.day === undefined) return facts.isMonthOnly ? words.monthOnly : words.noDate;
  if (facts.reminderDay === undefined) return words.noReminder;
  const untilReminder = daysUntil(today, {
    precision: 'exact',
    date: facts.reminderDay,
  });
  return untilReminder !== undefined && untilReminder < 0
    ? words.reminderPassed
    : words.withDate(facts.reminderDay);
}

/** The side card that points to Add, for what the user would rather sort later (Figma "In a hurry?"). */
export function HurryCard() {
  const t = useTranslations('records.form.hurry');
  return (
    <SectionCard title={t('title')} icon={Clock} className="bg-paper-raised gap-2">
      <p className="text-secondary text-muted-foreground">{t('body')}</p>
      <Link
        href={CAPTURE_PATH}
        className="text-primary-text text-label self-start font-bold underline underline-offset-2 print:hidden"
      >
        {t('link')}
      </Link>
    </SectionCard>
  );
}
