'use client';

import { biggestCost } from '@omniva/domain-rules';
import type { CostOfOwnership, MoneyAmount } from '@omniva/schemas';
import { Wallet } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { CostTile, COSTS_ID, Inclusions, Meta, TotalNotes } from '@/components/costs/record-costs';
import { useCostOfOwnership } from '@/components/costs/costs-queries';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { SectionCard } from '@/components/ui/section-card';

/** Whether the Trip has any cost that is part of it, so Jump to can leave Costs out when it has none. */
export function useHasTripCosts(tripId: string): boolean {
  const cost = useCostOfOwnership(tripId).data;
  return cost !== undefined && cost.included.length > 0;
}

/** How many names the total's line gives before it says "and 2 more". */
const MADE_OF_NAMES = 3;

/**
 * What the Trip is expected to cost (Figma "Card: Costs", plan story 122): the total of the costs
 * that are part of it and the biggest of them. Money here is expected, never marked as paid.
 */
export function TripCosts({ tripId }: { readonly tripId: string }) {
  const t = useTranslations('trips.costs');
  const heading = useTranslations('costs.card')('heading');
  const cost = useCostOfOwnership(tripId).data;
  if (cost === undefined || cost.included.length === 0) return null;

  return (
    <SectionCard
      id={COSTS_ID}
      title={heading}
      icon={Wallet}
      description={t('description')}
      className="scroll-mt-6"
    >
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <TripTotal cost={cost} />
        <BiggestCost cost={cost} />
      </div>
    </SectionCard>
  );
}

function TripTotal({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('trips.costs');
  const format = useFormatter();
  const headingId = useId();
  const money = useTidyMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const titles = [...new Set(cost.included.map(({ title }) => title))];
  const shown = titles.slice(0, MADE_OF_NAMES);
  const rest = titles.length - shown.length;
  // Where a figure was converted or is only projected, what it rests on stays one tap away.
  const hasDetail =
    cost.conversions.length > 0 || cost.included.some(({ kind }) => kind === 'projected');

  return (
    <CostTile
      label={t('total')}
      headingId={headingId}
      figure={cost.total.converted === null ? undefined : text(cost.total.converted)}
      {...(hasDetail && { workedOut: <Inclusions cost={cost} /> })}
    >
      <Meta>
        {t(rest > 0 ? 'madeOfMore' : 'madeOf', { titles: format.list(shown), count: rest })}
      </Meta>
      <TotalNotes cost={cost} />
    </CostTile>
  );
}

function BiggestCost({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('trips.costs');
  const headingId = useId();
  const money = useTidyMoneyFormat();
  const biggest = biggestCost(cost.included);
  // One cost alone is the total again.
  if (biggest?.total.converted == null || cost.included.length < 2) return null;
  const title = cost.included.find(({ recordId }) => recordId === biggest.recordId)?.title;

  return (
    <CostTile
      label={t('biggest')}
      headingId={headingId}
      figure={money(biggest.total.converted.minorUnits, biggest.total.converted.currency)}
    >
      <Meta>{title}</Meta>
    </CostTile>
  );
}
