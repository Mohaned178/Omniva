'use client';

import { biggestCost } from '@omniva/domain-rules';
import type { CostOfOwnership, MoneyAmount } from '@omniva/schemas';
import { Wallet } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { CostTile, COSTS_ID, ExpectedTile, Meta, SoFarTile } from '@/components/costs/record-costs';
import { useCostOfOwnership } from '@/components/costs/costs-queries';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { SectionCard } from '@/components/ui/section-card';

/** Whether the Trip has any cost that is part of it, so Jump to can leave Costs out when it has none. */
export function useHasTripCosts(tripId: string): boolean {
  const cost = useCostOfOwnership(tripId).data;
  return cost !== undefined && cost.included.length > 0;
}

/**
 * What the Trip is expected to cost (Figma "Card: Costs", plan story 122): what is recorded so far and what is
 * expected from the costs that are part of it, and the biggest of them. Money here is expected, never marked as paid.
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
        <SoFarTile cost={cost} />
        <ExpectedTile cost={cost} />
        <BiggestCost cost={cost} />
      </div>
    </SectionCard>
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
