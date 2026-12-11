'use client';

import { dayNumberOf, dayOfIso, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, RecurringItem } from '@omniva/schemas';
import { Calendar, Clock, Repeat, TriangleAlert } from 'lucide-react';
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

  const parts: string[] = [areaName(item.homeModule)];
  if (item.price === null) {
    parts.push(t('noPriceNotCounted'));
  } else {
    const amount = money(item.price.minorUnits, item.price.currency);
    if (item.cycle === null) {
      parts.push(t('noCycleNotCounted', { amount }));
    } else {
      parts.push(t('amountPerCycle', { amount, cycle: cycleWords(item.cycle) }));
      if (isEnding) parts.push(t('cancellationStarted'));
      else if (renewalDay === undefined) parts.push(t('noDate'));
      else parts.push(t('renews', { date: dates.short(isoDayOf(renewalDay)) }));
    }
  }

  const status = isEnding ? (
    <LifecyclePill state="ending">{t('ending')}</LifecyclePill>
  ) : daysUntil === undefined ? undefined : daysUntil < 0 ? (
    <StatusPill tone="warning" icon={TriangleAlert}>
      {t('status.passed')}
    </StatusPill>
  ) : daysUntil <= SOON_WITHIN_DAYS ? (
    <StatusPill tone="warning" icon={Clock}>
      {t('status.soon')}
    </StatusPill>
  ) : (
    <StatusPill tone="quiet" icon={Calendar}>
      {t('status.later')}
    </StatusPill>
  );

  return (
    <RecordRow
      href={recordPath(item.recordId)}
      module={item.homeModule}
      letter={item.title}
      title={item.title}
      secondLine={parts.join(' · ')}
      {...(renewalDay === undefined || daysUntil === undefined
        ? {}
        : {
            when: isEnding
              ? t('ends', { date: dates.short(isoDayOf(renewalDay)) })
              : upcomingWords(daysUntil, 'exact'),
            ...(isEnding ? {} : { exactDate: dates.long(isoDayOf(renewalDay)) }),
          })}
      {...(status === undefined ? {} : { status })}
    />
  );
}
