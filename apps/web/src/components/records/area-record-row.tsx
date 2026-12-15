'use client';

import { isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, LifeModule } from '@omniva/schemas';
import { Calendar, Clock, TriangleAlert, type RisoIcon } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { useCycleWords } from '@/components/recurring/use-cycle-words';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { RecordRow } from '@/components/ui/record-row';
import { SOON_WITHIN_DAYS } from '@/components/ui/soon-within-days';
import { StatusPill, type PillTone } from '@/components/ui/status-pill';
import { useDayWording } from '@/components/ui/use-day-wording';
import { recordPath } from '@/lib/routes';
import { hasNoRemindersLeft, type AreaRowFacts } from './area-row-facts';
import { useTypeWording } from './use-type-wording';

/** Dates further off than this say their year. */
const WITHIN_THE_YEAR_DAYS = 330;

/** A lifecycle state worth a pill of its own: the record has ended, lapsed or been closed. */
const PILLED_STATES = ['ending', 'expired', 'ended', 'disposed', 'done', 'past'] as const;

/** Areas whose undated records are waiting for a renewal date rather than just a date. */
const RENEWAL_AREAS: readonly LifeModule[] = ['subscriptions', 'finance', 'home'];

interface Timing {
  readonly tone: PillTone;
  readonly icon: RisoIcon;
  readonly label: 'soon' | 'later' | 'passed' | 'overdue';
}

/** Soon (a clock), Later (a calendar); a passed date is Passed, and Overdue for a Task only. */
function timingOf({ next, isTask }: AreaRowFacts): Timing | undefined {
  if (next === undefined) return undefined;
  if (next.daysUntil < 0) {
    return isTask
      ? { tone: 'destructive', icon: TriangleAlert, label: 'overdue' }
      : { tone: 'warning', icon: TriangleAlert, label: 'passed' };
  }
  return next.daysUntil <= SOON_WITHIN_DAYS
    ? { tone: 'warning', icon: Clock, label: 'soon' }
    : { tone: 'quiet', icon: Calendar, label: 'later' };
}

/**
 * One record of an Area list (Figma "Record row"): its tile, a title with a line of what matters
 * (price per cycle and reminder, the warranty, or the Type), the next date and a status in words.
 * Money is "expected", never paid; Omniva never says a thing has ended by itself.
 */
export function AreaRecordRow({
  facts,
  module,
  today,
  showsType,
  className,
}: {
  readonly facts: AreaRowFacts;
  readonly module: LifeModule;
  readonly today: CalendarDate;
  /** Whether the list mixes Types, so each row names its own. */
  readonly showsType: boolean;
  /** Room the row keeps at its end for something laid over it, such as a Task's button. */
  readonly className?: string;
}) {
  const t = useTranslations('areaList.row');
  const warranty = useTranslations('assets.warranty');
  const lifecycle = useTranslations('records.lifecycle');
  const reminders = useTranslations('keyDates.reminder');
  const wording = useTypeWording();
  // The year is left off a date within the year, as Figma shows it ("4 Jan"), and said beyond.
  const nearDates = useDayWording();
  const farDates = useDayWording(today);
  const upcomingWords = useUpcomingWords();
  const money = useTidyMoneyFormat();
  const cycleWords = useCycleWords();
  const { record, next } = facts;
  const state = record.lifecycleState;
  const isEnding = state === 'ending';
  const dayText = (day: CalendarDate, precision: 'exact' | 'month', long = false): string => {
    const dates =
      next !== undefined && Math.abs(next.daysUntil) > WITHIN_THE_YEAR_DAYS ? farDates : nearDates;
    return precision === 'month'
      ? dates.month(isoDayOf(day))
      : long
        ? dates.long(isoDayOf(day))
        : dates.short(isoDayOf(day));
  };

  const reminderLine = (): readonly string[] => {
    if (next === undefined || hasNoRemindersLeft(record)) return [];
    return [
      facts.reminderDaysBefore === undefined
        ? reminders('none')
        : t('reminder', { count: facts.reminderDaysBefore }),
    ];
  };

  const details = (): readonly string[] => {
    if (facts.isPriced) {
      const { price, cycle } = facts;
      const priceText =
        price === undefined
          ? t('noPrice')
          : cycle === undefined
            ? money(price.minorUnits, price.currency)
            : t('price', {
                amount: money(price.minorUnits, price.currency),
                cycle: cycleWords(cycle),
              });
      return [priceText, ...(isEnding ? [t('cancellationStarted')] : reminderLine())];
    }
    const status = facts.warranty;
    if (status === undefined) return reminderLine();
    switch (status.status) {
      case 'under_warranty':
        return [
          warranty('underUntil', { date: dayText(status.endsOn.day, status.endsOn.precision) }),
        ];
      case 'past_warranty':
        return [warranty('endedOn', { date: dayText(status.endsOn.day, status.endsOn.precision) })];
      case 'ended_with_item':
        return [warranty('endedWithItem')];
      case 'not_recorded':
        return reminderLine();
      default: {
        const unknownStatus: never = status;
        return [String(unknownStatus)];
      }
    }
  };

  const secondLine = [...(showsType ? [wording.typeName(record.typeKey)] : []), ...details()].join(
    ' · ',
  );

  const when = ((): string | undefined => {
    if (next === undefined) {
      if (!facts.hasKeyDates) return undefined;
      return t(RENEWAL_AREAS.includes(module) ? 'noRenewalDate' : 'noDate');
    }
    const date = dayText(next.day, next.precision);
    if (isEnding) return t('ends', { date });
    // Words ("in 2 days") only where the date is close, or already gone by.
    if (next.daysUntil > SOON_WITHIN_DAYS) return date;
    return t('dateAndWords', { date, words: upcomingWords(next.daysUntil, next.precision) });
  })();

  const timing = timingOf(facts);
  const pilled = PILLED_STATES.find((candidate) => candidate === state);
  const status =
    pilled !== undefined ? (
      <LifecyclePill state={pilled}>{lifecycle(pilled)}</LifecyclePill>
    ) : timing === undefined ? undefined : (
      <StatusPill tone={timing.tone} icon={timing.icon}>
        {t(`status.${timing.label}`)}
      </StatusPill>
    );

  return (
    <RecordRow
      href={recordPath(record.id)}
      module={record.homeModule}
      letter={record.title}
      title={record.title}
      {...(secondLine === '' ? {} : { secondLine })}
      {...(when === undefined ? {} : { when })}
      {...(next === undefined || isEnding
        ? {}
        : { exactDate: dayText(next.day, next.precision, true) })}
      {...(status === undefined ? {} : { status })}
      {...(className === undefined ? {} : { className })}
    />
  );
}
