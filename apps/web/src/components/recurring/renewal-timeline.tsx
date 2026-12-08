'use client';

import type { RecurringItem } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useDayText } from '@/components/costs/use-day-text';
import { useMoneyFormat } from '@/components/costs/use-money-format';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { recordPath } from '@/lib/routes';
import { useCycleWords } from './use-cycle-words';

/** The first seven characters of a calendar date: its year and month, such as 2027-03. */
const MONTH_TEXT_LENGTH = 7;

interface RenewalMonth {
  /** The month as 2027-03, or null for the commitments with no renewal date yet. */
  readonly month: string | null;
  readonly items: readonly RecurringItem[];
}

/** Groups items already in renewal order by the month they renew in, the undated last. */
function monthsOf(items: readonly RecurringItem[]): readonly RenewalMonth[] {
  const months: { month: string | null; items: RecurringItem[] }[] = [];
  for (const item of items) {
    const month =
      item.nextRenewalOn === null ? null : item.nextRenewalOn.slice(0, MONTH_TEXT_LENGTH);
    const last = months.at(-1);
    if (last !== undefined && last.month === month) last.items.push(item);
    else months.push({ month, items: [item] });
  }
  return months;
}

/** The commitments in the order they renew, month by month, each saying what it costs and when. */
export function RenewalTimeline({ items }: { readonly items: readonly RecurringItem[] }) {
  const t = useTranslations('recurring.timeline');
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {monthsOf(items).map(({ month, items: inMonth }) => (
        <RenewalMonthGroup key={month ?? 'undated'} month={month} items={inMonth} />
      ))}
    </section>
  );
}

function RenewalMonthGroup({ month, items }: RenewalMonth) {
  const t = useTranslations('recurring.timeline');
  const format = useFormatter();
  const headingId = useId();
  const heading =
    month === null
      ? t('noDate')
      : format.dateTime(new Date(`${month}-01T00:00:00Z`), {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        });

  return (
    <div className="space-y-2">
      <h3 id={headingId} className="font-medium">
        {heading}
      </h3>
      <ul aria-labelledby={headingId} className="space-y-3">
        {items.map((item) => (
          <RenewalRow key={item.recordId} item={item} />
        ))}
      </ul>
    </div>
  );
}

function RenewalRow({ item }: { readonly item: RecurringItem }) {
  const t = useTranslations('recurring.timeline');
  const dayText = useDayText();

  return (
    <li className="space-y-0.5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={recordPath(item.recordId)} className="underline">
          {item.title}
        </Link>
        {item.lifecycleState === 'ending' ? (
          <LifecyclePill state="ending">{t('ending')}</LifecyclePill>
        ) : null}
        <PriceAndCycle item={item} />
        {item.nextRenewalOn === null ? null : (
          <span className="text-muted-foreground">
            {t('renews', { date: dayText(item.nextRenewalOn) })}
          </span>
        )}
      </p>
      {item.isCounted ? null : <p className="text-muted-foreground text-sm">{t('notCounted')}</p>}
    </li>
  );
}

/** What one cycle costs and how the cycle reads in words; each only when it is known. */
function PriceAndCycle({ item }: { readonly item: RecurringItem }) {
  const t = useTranslations('recurring.timeline');
  const money = useMoneyFormat();
  const cycleWords = useCycleWords();
  if (item.price === null) return <span>{t('noPrice')}</span>;
  const amount = money(item.price.minorUnits, item.price.currency);
  return (
    <span>
      {item.cycle === null
        ? amount
        : t('amountPerCycle', { amount, cycle: cycleWords(item.cycle) })}
    </span>
  );
}
