'use client';

import type { CostOfOwnership, MoneyAmount, ProjectedMoney } from '@omniva/schemas';
import { Wallet } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { SectionCard } from '@/components/ui/section-card';
import { areaInk } from '@/lib/modules';
import { useCostOfOwnership, useProjectedMoney } from './costs-queries';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useTidyMoneyFormat } from './use-money-format';

/** The id the Jump to chips lead to. */
export const COSTS_ID = 'record-costs';

/** What the card would say: an Obligation's own coming cycles, or what its linked ones will cost. */
function useCostFacts(recordId: string) {
  const own = useProjectedMoney(recordId).data ?? [];
  const cost = useCostOfOwnership(recordId).data;
  const hasOwnership = cost !== undefined && cost.included.length > 0;
  const linkedProjected =
    cost !== undefined &&
    ((cost.projected.converted?.minorUnits ?? 0) > 0 || cost.projected.unconverted.length > 0);
  return { own, cost, hasOwnership, linkedProjected };
}

/** Whether the Costs card has anything to say, so Jump to can leave it out when it has not. */
export function useHasCosts(recordId: string): boolean {
  const { own, hasOwnership, linkedProjected } = useCostFacts(recordId);
  return own.length > 0 || hasOwnership || linkedProjected;
}

/**
 * What a record costs and what is expected (Figma "Card: Costs"): shown only where there is
 * something to say. Expected costs are never marked as paid.
 */
export function RecordCosts({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('costs.card');
  const { own, cost, hasOwnership, linkedProjected } = useCostFacts(recordId);
  if (own.length === 0 && !hasOwnership && !linkedProjected) return null;

  return (
    <SectionCard
      id={COSTS_ID}
      title={t('heading')}
      icon={Wallet}
      description={t('note')}
      className="scroll-mt-6"
    >
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {own.length > 0 ? (
          <OwnCycles projected={own} />
        ) : cost !== undefined && linkedProjected ? (
          <LinkedUpcoming cost={cost} />
        ) : null}
        {cost !== undefined && hasOwnership ? <CostOfOwnership cost={cost} /> : null}
      </div>
    </SectionCard>
  );
}

/** A finance-tint tile: a small label, a large figure and what it is made of. */
export function CostTile({
  label,
  headingId,
  figure,
  children,
  workedOut,
}: {
  readonly label: string;
  readonly headingId: string;
  readonly figure?: string | undefined;
  /** The figure's one line, and whatever must be seen at once (a total that leaves amounts out). */
  readonly children: ReactNode;
  /** What the figure is made of: kept, but behind "How this is worked out". */
  readonly workedOut?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className="border-border flex flex-col gap-1 rounded-2xl border-2 p-4"
      style={{ background: areaInk('finance', 'tint') }}
    >
      <h3
        id={headingId}
        className="text-eyebrow font-extrabold tracking-[0.1em] uppercase"
        style={{ color: areaInk('finance', 'deep') }}
      >
        {label}
      </h3>
      {figure === undefined ? null : (
        <p className="font-display text-[30px] leading-[1.05] font-extrabold tracking-[-0.02em]">
          {figure}
        </p>
      )}
      {children}
      {workedOut === undefined ? null : <WorkedOut>{workedOut}</WorkedOut>}
    </section>
  );
}

/** "How this is worked out": closed until asked for, a teal link-button like the card's other actions. */
function WorkedOut({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('costs.card');
  return (
    <details className="group mt-1">
      <summary className="text-primary-text text-label inline-flex min-h-11 cursor-pointer list-none items-center underline underline-offset-2 [&::-webkit-details-marker]:hidden">
        {t('workedOut')}
      </summary>
      <div className="grid gap-1.5 pb-1">{children}</div>
    </details>
  );
}

export function Meta({ children }: { readonly children: ReactNode }) {
  return <p className="text-secondary text-muted-foreground">{children}</p>;
}

/** An Obligation's own coming cycles: the soonest as the figure, the rest after it. */
function OwnCycles({ projected }: { readonly projected: ProjectedMoney['projected'] }) {
  const t = useTranslations('costs.projected');
  const headingId = useId();
  const { dated: dayText } = useDayWording();
  const money = useTidyMoneyFormat();
  const [next, ...later] = projected;
  if (next === undefined) return null;

  return (
    <CostTile
      label={t('heading')}
      headingId={headingId}
      figure={money(next.amount.minorUnits, next.amount.currency)}
      workedOut={
        <>
          {later.length === 0 ? null : (
            <ul>
              {later.map(({ on, amount }) => (
                <li key={on} className="text-secondary text-muted-foreground">
                  {t('then', {
                    date: dayText(on),
                    amount: money(amount.minorUnits, amount.currency),
                  })}
                </li>
              ))}
            </ul>
          )}
          <Meta>{t('note')}</Meta>
        </>
      }
    >
      <Meta>{t('expectedOn', { date: dayText(next.on) })}</Meta>
    </CostTile>
  );
}

/** What the commitments linked to the record are expected to cost soon. */
function LinkedUpcoming({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.projected');
  const headingId = useId();
  const money = useTidyMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const { converted, unconverted } = cost.projected;
  const figure = converted === null ? unconverted.map(text).join(', ') : text(converted);
  const titles = cost.included
    .filter(({ kind }) => kind === 'projected')
    .map(({ title }) => title)
    .join(', ');

  return (
    <CostTile label={t('heading')} headingId={headingId} figure={figure}>
      <Meta>{t('expectedFrom', { titles })}</Meta>
    </CostTile>
  );
}

function CostOfOwnership({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const headingId = useId();
  const money = useTidyMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const { total, recorded, projected } = cost;

  return (
    <CostTile
      label={t('heading')}
      headingId={headingId}
      figure={total.converted === null ? undefined : text(total.converted)}
      workedOut={
        <>
          {recorded.converted === null ? null : (
            <Meta>{t('recordedPart', { amount: text(recorded.converted) })}</Meta>
          )}
          {projected.converted === null || projected.converted.minorUnits === 0 ? null : (
            <Meta>{t('projectedPart', { amount: text(projected.converted) })}</Meta>
          )}
          <Inclusions cost={cost} />
        </>
      }
    >
      <Meta>
        <MadeOf cost={cost} />
      </Meta>
      <TotalNotes cost={cost} />
    </CostTile>
  );
}

/** What a total must own up to: no main currency, amounts it leaves out, or a conversion. */
export function TotalNotes({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const money = useTidyMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const { total } = cost;
  return (
    <>
      {total.converted === null ? (
        <Meta>{t('noMainCurrency')}</Meta>
      ) : total.unconverted.length > 0 ? (
        // A total that leaves amounts out must not read as the whole.
        <Meta>
          {t('partialTotal', {
            amount: text(total.converted),
            amounts: total.unconverted.map(text).join(', '),
          })}
        </Meta>
      ) : cost.isApproximate ? (
        <Meta>{t('approximateTotal', { amount: text(total.converted) })}</Meta>
      ) : null}
      {total.converted === null && total.unconverted.length > 0 ? (
        <Meta>{t('unconverted', { amounts: total.unconverted.map(text).join(', ') })}</Meta>
      ) : null}
    </>
  );
}

/** The figure's one line: what it counts, by name ("Counts New brakes and Car insurance"). */
function MadeOf({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const format = useFormatter();
  const titles = [...new Set(cost.included.map(({ title }) => title))];
  const shown = titles.slice(0, MADE_OF_NAMES);
  const rest = titles.length - shown.length;
  return t(rest > 0 ? 'madeOfMore' : 'madeOf', { titles: format.list(shown), count: rest });
}

/** How many names the line gives before it says "and 2 more". */
const MADE_OF_NAMES = 3;

/** What the total is made of, so it never has to be taken on trust. */
export function Inclusions({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const { dated: dayText } = useDayWording();
  const listId = useId();
  const hasProjected = cost.included.some(({ kind }) => kind === 'projected');

  return (
    <div className="space-y-1.5">
      <h4 id={listId} className="text-label">
        {t('includes')}
      </h4>
      <ul aria-labelledby={listId} className="text-secondary text-muted-foreground space-y-0.5">
        {cost.included.map(({ recordId, title, kind, parts }) => (
          <li key={`${kind}-${recordId}`}>
            {kind === 'recorded' ? title : t('includedProjected', { title, count: parts })}
          </li>
        ))}
      </ul>
      {hasProjected ? (
        <Meta>
          {t('window', { from: dayText(cost.projectedFrom), until: dayText(cost.projectedUntil) })}
        </Meta>
      ) : null}
      {cost.conversions.map(({ from, to, rate, publishedOn, source }) => (
        <Meta key={from}>
          {t('conversion', { from, to, rate, date: dayText(publishedOn), source })}
        </Meta>
      ))}
    </div>
  );
}
