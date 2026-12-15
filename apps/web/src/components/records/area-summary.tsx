'use client';

import type { CalendarDate, LifeModule, OverviewDecision } from '@omniva/schemas';
import { isoDayOf } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { APP_HOME_PATH } from '@/lib/routes';
import { areaIconOf } from './area-icons';
import { nextUpRow, type AreaRowFacts } from './area-row-facts';

const EYEBROW_CLASS = 'text-eyebrow font-extrabold tracking-[0.1em] uppercase';
const CARD_CLASS = 'gap-1.5 [&>div:first-child]:order-2';

/**
 * The two cards under an area's head: the next date and what Omniva wants decided soon. A card
 * with nothing to say is left out rather than shown empty, and the whole row with it.
 */
export function AreaSummary({
  module,
  rows,
  today,
  decision,
}: {
  readonly module: LifeModule;
  readonly rows: readonly AreaRowFacts[];
  readonly today: CalendarDate;
  /** The Overview's decision; shown here only when it is about a record of this area. */
  readonly decision: OverviewDecision | null | undefined;
}) {
  const decisionHere =
    decision !== null &&
    decision !== undefined &&
    rows.some(({ record }) => record.id === decision.recordId)
      ? decision
      : undefined;
  // The record Decide soon asks about is not shown again as the next renewal.
  const next =
    module === 'social'
      ? undefined
      : nextUpRow(rows.filter(({ record }) => record.id !== decisionHere?.recordId));
  if (next === undefined && decisionHere === undefined) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2" data-slot="area-summary">
      {next === undefined ? null : <NextCard module={module} facts={next} today={today} />}
      {decisionHere === undefined ? null : <DecideCard module={module} decision={decisionHere} />}
    </div>
  );
}

function CardEyebrow({ children, ink }: { readonly children: string; readonly ink?: string }) {
  return (
    <p className={EYEBROW_CLASS} style={ink === undefined ? undefined : { color: ink }}>
      {children}
    </p>
  );
}

function NextCard({
  module,
  facts,
  today,
}: {
  readonly module: LifeModule;
  readonly facts: AreaRowFacts;
  readonly today: CalendarDate;
}) {
  const t = useTranslations('areaList.nextCard');
  const words = useTranslations(`areaList.areas.${module}`);
  const dates = useDayWording(today);
  const upcomingWords = useUpcomingWords();
  const money = useTidyMoneyFormat();
  const { record, next, price } = facts;
  if (next === undefined) return null;
  // A trial ends and a loan is paid; only a renewing commitment has a "next renewal".
  const eyebrow =
    record.typeKey === 'free_trial'
      ? t('trial')
      : record.typeKey === 'loan'
        ? t('loan')
        : words('next');
  const iso = isoDayOf(next.day);
  const date = next.precision === 'month' ? dates.month(iso) : dates.long(iso);
  const distance = upcomingWords(next.daysUntil, next.precision);
  return (
    <SectionCard
      title={t('title', { title: record.title, date })}
      icon={areaIconOf(module)}
      className={CARD_CLASS}
    >
      <CardEyebrow>{eyebrow}</CardEyebrow>
      <p className="text-secondary text-muted-foreground order-3">
        {price === undefined
          ? t('inNoAmount', { words: distance })
          : t('in', { words: distance, amount: money(price.minorUnits, price.currency) })}
      </p>
    </SectionCard>
  );
}

function DecideCard({
  module,
  decision,
}: {
  readonly module: LifeModule;
  readonly decision: OverviewDecision;
}) {
  const t = useTranslations('areaList.decide');
  return (
    <SectionCard
      title={t(decision.kind, { title: decision.recordTitle })}
      icon={areaIconOf(module)}
      className={CARD_CLASS}
      style={{ background: 'var(--area-assets-tint)' }}
    >
      <CardEyebrow ink="var(--area-assets-deep)">{t('eyebrow')}</CardEyebrow>
      <Link
        href={APP_HOME_PATH}
        className="text-primary-text text-label order-3 w-fit font-bold underline underline-offset-2"
      >
        {t('answer')}
      </Link>
    </SectionCard>
  );
}
