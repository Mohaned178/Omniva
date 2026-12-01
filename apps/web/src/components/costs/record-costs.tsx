'use client';

import type { CostOfOwnership, MoneyAmount } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { useCostOfOwnership, useProjectedMoney } from './costs-queries';
import { useMoneyFormat } from './use-money-format';

/** What a record costs, and what an Obligation will cost: shown only where there is something to say. */
export function RecordCosts({ recordId }: { readonly recordId: string }) {
  return (
    <>
      <ProjectedCosts recordId={recordId} />
      <CostOfOwnershipSection recordId={recordId} />
    </>
  );
}

function useDayText() {
  const format = useFormatter();
  // A calendar date has no time zone (CODING_STANDARDS §6): shown as UTC, the same day everywhere.
  return (iso: string): string =>
    format.dateTime(new Date(`${iso}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}

function ProjectedCosts({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('costs.projected');
  const dayText = useDayText();
  const money = useMoneyFormat();
  const headingId = useId();
  const projected = useProjectedMoney(recordId).data ?? [];
  if (projected.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <p className="text-muted-foreground">{t('note')}</p>
      <ul className="space-y-1">
        {projected.map(({ on, amount }) => (
          <li key={on}>
            {t('line', {
              date: dayText(on),
              amount: money(amount.minorUnits, amount.currency),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}

function CostOfOwnershipSection({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('costs.ownership');
  const headingId = useId();
  const cost = useCostOfOwnership(recordId).data;
  if (cost === undefined || cost.included.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <Totals cost={cost} />
      <Inclusions cost={cost} />
    </section>
  );
}

function Totals({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const money = useMoneyFormat();
  const text = (amount: MoneyAmount) => money(amount.minorUnits, amount.currency);
  const { total, recorded, projected } = cost;

  return (
    <div className="space-y-1">
      {total.converted === null ? (
        <p className="text-muted-foreground">{t('noMainCurrency')}</p>
      ) : (
        <p className="text-lg font-medium">
          {total.unconverted.length > 0
            ? // A total that leaves amounts out must not read as the whole.
              t('partialTotal', {
                amount: text(total.converted),
                amounts: total.unconverted.map(text).join(', '),
              })
            : t(cost.isApproximate ? 'approximateTotal' : 'total', {
                amount: text(total.converted),
              })}
        </p>
      )}
      {recorded.converted === null ? null : (
        <p>{t('recordedPart', { amount: text(recorded.converted) })}</p>
      )}
      {projected.converted === null || projected.converted.minorUnits === 0 ? null : (
        <p>{t('projectedPart', { amount: text(projected.converted) })}</p>
      )}
      {total.converted === null && total.unconverted.length > 0 ? (
        <p>{t('unconverted', { amounts: total.unconverted.map(text).join(', ') })}</p>
      ) : null}
    </div>
  );
}

/** What the total is made of, so it never has to be taken on trust. */
function Inclusions({ cost }: { readonly cost: CostOfOwnership }) {
  const t = useTranslations('costs.ownership');
  const dayText = useDayText();
  const listId = useId();
  const hasProjected = cost.included.some(({ kind }) => kind === 'projected');

  return (
    <div className="space-y-2">
      <h3 id={listId} className="font-medium">
        {t('includes')}
      </h3>
      <ul aria-labelledby={listId} className="space-y-1">
        {cost.included.map(({ recordId, title, kind, parts }) => (
          <li key={`${kind}-${recordId}`}>
            {kind === 'recorded' ? title : t('includedProjected', { title, count: parts })}
          </li>
        ))}
      </ul>
      {hasProjected ? (
        <p className="text-muted-foreground text-sm">
          {t('window', { from: dayText(cost.projectedFrom), until: dayText(cost.projectedUntil) })}
        </p>
      ) : null}
      {cost.conversions.map(({ from, to, rate, publishedOn, source }) => (
        <p key={from} className="text-muted-foreground text-sm">
          {t('conversion', { from, to, rate, date: dayText(publishedOn), source })}
        </p>
      ))}
    </div>
  );
}
