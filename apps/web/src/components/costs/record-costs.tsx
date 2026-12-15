'use client';

import type { CostOfOwnership, MoneyAmount, ProjectedMoney } from '@omniva/schemas';
import { Wallet } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { SectionCard } from '@/components/ui/section-card';
import { areaInk } from '@/lib/modules';
import { useCostOfOwnership, useProjectedMoney } from './costs-queries';
import { useRateText } from '@/components/ui/use-rate-text';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useTidyMoneyFormat } from './use-money-format';

/** The id the Jump to chips lead to. */
export const COSTS_ID = 'record-costs';

/** What the card would say: an Obligation's own coming cycles, or what its cost of ownership holds. */
function useCostFacts(recordId: string) {
  const own = useProjectedMoney(recordId).data ?? [];
  const cost = useCostOfOwnership(recordId).data;
  const hasOwnership = cost !== undefined && cost.included.length > 0;
  return { own, cost, hasOwnership };
}

/** Whether the Costs card has anything to say, so Jump to can leave it out when it has not. */
export function useHasCosts(recordId: string): boolean {
  const { own, hasOwnership } = useCostFacts(recordId);
  return own.length > 0 || hasOwnership;
}

/**
 * What a record costs and what is expected (Figma "Card: Costs"): shown only where there is
 * something to say. Expected costs are never marked as paid.
 */
export function RecordCosts({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('costs.card');
  const { own, cost, hasOwnership } = useCostFacts(recordId);
  if (own.length === 0 && !hasOwnership) return null;

  return (
    <SectionCard
      id={COSTS_ID}
      title={t('heading')}
      icon={Wallet}
      description={t('note')}
      className="scroll-mt-6"
    >
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {own.length > 0 ? <OwnCycles projected={own} /> : null}
        {cost !== undefined && hasOwnership ? (
          <>
            <SoFarTile cost={cost} recordId={recordId} />
            <ExpectedTile cost={cost} />
          </>
        ) : null}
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

/** How many names the line gives before it says "and 2 more". */
const MADE_OF_NAMES = 3;

/** What is recorded so far: the record's own purchase price and the costs entered. Never a total with Expected. */
export function SoFarTile({
  cost,
  recordId,
}: {
  readonly cost: CostOfOwnership;
  /** The record the card is on, whose own purchase price is one of the parts. */
  readonly recordId?: string | undefined;
}) {
  const t = useTranslations('costs.soFar');
  const headingId = useId();
  const money = useTidyMoneyFormat();
  const included = cost.included.filter(({ kind }) => kind === 'recorded');
  if (included.length === 0) return null;
  const { converted } = cost.recorded;

  return (
    <CostTile
      label={t('heading')}
      headingId={headingId}
      figure={converted === null ? undefined : money(converted.minorUnits, converted.currency)}
      workedOut={<Inclusions cost={cost} kind="recorded" recordId={recordId} />}
    >
      <Meta>
        <MadeOf included={included} recordId={recordId} />
      </Meta>
      <FigureNotes cost={cost} subtotal={cost.recorded} />
    </CostTile>
  );
}

/** What the Obligations are projected to cost, with the days that covers. Expected, never paid. */
export function ExpectedTile({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.expected');
  const headingId = useId();
  const { dated: dayText } = useDayWording();
  const money = useTidyMoneyFormat();
  const included = cost.included.filter(({ kind }) => kind === 'projected');
  if (included.length === 0) return null;
  const { converted } = cost.projected;

  return (
    <CostTile
      label={t('heading')}
      headingId={headingId}
      figure={converted === null ? undefined : money(converted.minorUnits, converted.currency)}
      workedOut={<Inclusions cost={cost} kind="projected" />}
    >
      <Meta>
        <MadeOf included={included} />
      </Meta>
      <Meta>
        {t('window', { from: dayText(cost.projectedFrom), until: dayText(cost.projectedUntil) })}
      </Meta>
      <FigureNotes cost={cost} subtotal={cost.projected} />
    </CostTile>
  );
}

/** What a figure must own up to: no main currency, amounts it leaves out, or a conversion. */
function FigureNotes({
  cost,
  subtotal,
}: {
  readonly cost: CostOfOwnership;
  readonly subtotal: CostOfOwnership['recorded'];
}) {
  const t = useTranslations('costs.ownership');
  const money = useTidyMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const { converted, unconverted } = subtotal;
  return (
    <>
      {converted === null ? (
        <Meta>{t('noMainCurrency')}</Meta>
      ) : unconverted.length > 0 ? (
        // A figure that leaves amounts out must not read as the whole.
        <Meta>
          {t('partialTotal', {
            amount: text(converted),
            amounts: unconverted.map(text).join(', '),
          })}
        </Meta>
      ) : cost.isApproximate ? (
        <Meta>{t('approximateTotal', { amount: text(converted) })}</Meta>
      ) : null}
      {converted === null && unconverted.length > 0 ? (
        <Meta>{t('unconverted', { amounts: unconverted.map(text).join(', ') })}</Meta>
      ) : null}
    </>
  );
}

/** The figure's one line: what it counts, by name ("Counts New brakes and Car insurance"). */
function MadeOf({
  included,
  recordId,
}: {
  readonly included: CostOfOwnership['included'];
  readonly recordId?: string | undefined;
}) {
  const t = useTranslations('costs.ownership');
  const format = useFormatter();
  const names = [
    ...new Set(
      included.map(({ title, recordId: id }) => (id === recordId ? t('purchasePrice') : title)),
    ),
  ];
  const shown = names.slice(0, MADE_OF_NAMES);
  const rest = names.length - shown.length;
  return t(rest > 0 ? 'madeOfMore' : 'madeOf', { titles: format.list(shown), count: rest });
}

/** What a figure is made of, so it never has to be taken on trust, and the rates it was converted at. */
export function Inclusions({
  cost,
  kind,
  recordId,
}: {
  readonly cost: CostOfOwnership;
  readonly kind: 'recorded' | 'projected';
  /** The record the card is on: its own entry is its purchase price. */
  readonly recordId?: string | undefined;
}) {
  const t = useTranslations('costs.ownership');
  const { dated: dayText } = useDayWording();
  const rateText = useRateText();
  const listId = useId();

  return (
    <div className="space-y-1.5">
      <h4 id={listId} className="text-label">
        {t('includes')}
      </h4>
      <ul aria-labelledby={listId} className="text-secondary text-muted-foreground space-y-0.5">
        {cost.included
          .filter((source) => source.kind === kind)
          .map(({ recordId: id, title, parts }) => (
            <li key={id}>
              {kind === 'projected'
                ? t('includedProjected', { title, count: parts })
                : id === recordId
                  ? t('purchasePrice')
                  : title}
            </li>
          ))}
      </ul>
      {cost.conversions.map(({ from, to, rate, publishedOn, source }) => (
        <Meta key={from}>
          {t('conversion', { from, to, rate: rateText(rate), date: dayText(publishedOn), source })}
        </Meta>
      ))}
    </div>
  );
}
