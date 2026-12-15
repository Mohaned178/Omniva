'use client';

import { dayNumberOf, dayOfIso, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, RecurringItem } from '@omniva/schemas';
import { Calendar, Clock, Repeat } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { useShortAreaName } from '@/components/ui/area-name';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { RecordRow } from '@/components/ui/record-row';
import { SectionCard } from '@/components/ui/section-card';
import { SOON_WITHIN_DAYS } from '@/components/ui/soon-within-days';
import { StatusPill } from '@/components/ui/status-pill';
import { useDayWording } from '@/components/ui/use-day-wording';
import { recordPath } from '@/lib/routes';
import { useCycleWords } from './use-cycle-words';

/**
 * The commitments in the order they renew (Figma "Renewals"), each a record row saying what it
 * costs, when it renews and, within two weeks, that it is Soon. Omniva never marks one ended by
 * itself: "Ending" is only what the user started.
 */
export function RenewalTimeline({
  items,
  today,
}: {
  readonly items: readonly RecurringItem[];
  readonly today: CalendarDate;
}) {
  const t = useTranslations('recurring.timeline');
  return (
    <SectionCard title={t('heading')} icon={Repeat} description={t('sorted')}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {items.map((item) => (
          <li key={item.recordId}>
            <RenewalRow item={item} today={today} />
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function RenewalRow({
  item,
  today,
}: {
  readonly item: RecurringItem;
  readonly today: CalendarDate;
}) {
  const t = useTranslations('recurring.timeline');
  const areaName = useShortAreaName();
  const money = useTidyMoneyFormat();
  const cycleWords = useCycleWords();
  const upcomingWords = useUpcomingWords();
  const dates = useDayWording(today);
  const isEnding = item.lifecycleState === 'ending';
  const renewalDay = item.nextRenewalOn === null ? undefined : dayOfIso(item.nextRenewalOn);
  const daysUntil =
    renewalDay === undefined ? undefined : dayNumberOf(renewalDay) - dayNumberOf(today);

  /** A month-only renewal reads as the month ("Feb 2027"), a known day as the day. */
  function renewalText(day: CalendarDate): string {
    return item.nextRenewalPrecision === 'month'
      ? dates.month(isoDayOf(day))
      : dates.short(isoDayOf(day));
  }

  function renewalState(): string {
    if (isEnding) return t('cancellationStarted');
    if (renewalDay === undefined) return t('noDate');
    return t('renews', { date: renewalText(renewalDay) });
  }

  function details(): string {
    if (item.price === null) return t('noPriceNotCounted');
    const amount = money(item.price.minorUnits, item.price.currency);
    if (item.cycle === null) return t('noCycleNotCounted', { amount });
    const price = t('amountPerCycle', { amount, cycle: cycleWords(item.cycle) });
    return t('priceAndState', { price, state: renewalState() });
  }

  const status =
    daysUntil === undefined && !isEnding ? undefined : (
      <RenewalStatus isEnding={isEnding} daysUntil={daysUntil} />
    );

  return (
    <RecordRow
      href={recordPath(item.recordId)}
      module={item.homeModule}
      letter={item.title}
      title={item.title}
      secondLine={t('secondLine', { area: areaName(item.homeModule), details: details() })}
      {...(renewalDay === undefined || daysUntil === undefined
        ? {}
        : {
            when: isEnding
              ? t('ends', { date: renewalText(renewalDay) })
              : upcomingWords(daysUntil, 'exact'),
            ...(isEnding ? {} : { exactDate: renewalText(renewalDay) }),
          })}
      {...(status === undefined ? {} : { status })}
    />
  );
}

/**
 * The pill that says where a renewal stands. A date already gone is only "Passed", in ink like
 * "Later": an Obligation is never overdue, and Omniva does not say it has ended.
 */
function RenewalStatus({
  isEnding,
  daysUntil,
}: {
  readonly isEnding: boolean;
  readonly daysUntil: number | undefined;
}) {
  const t = useTranslations('recurring.timeline');
  if (isEnding) return <LifecyclePill state="ending">{t('ending')}</LifecyclePill>;
  if (daysUntil === undefined) return null;
  if (daysUntil >= 0 && daysUntil <= SOON_WITHIN_DAYS) {
    return (
      <StatusPill tone="warning" icon={Clock}>
        {t('status.soon')}
      </StatusPill>
    );
  }
  return (
    <StatusPill tone="quiet" icon={Calendar}>
      {daysUntil < 0 ? t('status.passed') : t('status.later')}
    </StatusPill>
  );
}
