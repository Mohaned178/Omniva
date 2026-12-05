'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { minorUnitsOfAmountText, parseRecurrenceRule } from '@omniva/domain-rules';
import {
  isKnownCurrency,
  type MoneyField,
  type PriceHistory,
  type RecordView,
} from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useMoneyFormat } from '@/components/costs/use-money-format';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { usePriceHistory } from './recurring-queries';
import { useCycleWords } from './use-cycle-words';
import { useRecordPriceChange } from './use-record-price-change';

interface RecordPriceHistoryProps {
  readonly record: RecordView;
  /** The money field of the record's Type that holds what one cycle costs. */
  readonly cost: MoneyField;
}

/**
 * What a commitment has cost over time, and a way to record that its price changed (spec: price
 * history). A price is typed in the currency's major units, as the Amount field elsewhere.
 */
export function RecordPriceHistory({ record, cost }: RecordPriceHistoryProps) {
  const t = useTranslations('recurring.price');
  const headingId = useId();
  const history = usePriceHistory(record.id);
  const currency = record.fields[cost.currencyField];

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <RepeatsLine record={record} />
      {history.data === undefined ? (
        history.isError ? (
          <p role="alert">{t('loadFailed')}</p>
        ) : null
      ) : (
        <Prices history={history.data} />
      )}
      {typeof currency === 'string' && isKnownCurrency(currency) ? (
        <NewPriceForm record={record} cost={cost} currency={currency} />
      ) : (
        <p className="text-muted-foreground">{t('needsPrice')}</p>
      )}
    </section>
  );
}

/** How the commitment's cycle reads in words, when it has one. */
function RepeatsLine({ record }: { readonly record: RecordView }) {
  const t = useTranslations('recurring.price');
  const cycleWords = useCycleWords();
  const rule = record.recurrence === null ? undefined : parseRecurrenceRule(record.recurrence.rule);
  if (rule === undefined) return null;
  return <p className="text-muted-foreground">{t('repeats', { cycle: cycleWords(rule) })}</p>;
}

function Prices({ history }: { readonly history: PriceHistory }) {
  const t = useTranslations('recurring.price');
  const format = useFormatter();
  const money = useMoneyFormat();
  if (history.prices.length === 0) return <p className="text-muted-foreground">{t('none')}</p>;

  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {history.prices.map(({ since, amount }) => (
          <li key={since}>
            {t('since', {
              date: format.dateTime(new Date(since), { dateStyle: 'medium' }),
              amount: money(amount.minorUnits, amount.currency),
            })}
          </li>
        ))}
      </ul>
      {history.yearOnYear === null ? null : <YearOnYear percent={history.yearOnYear.percent} />}
    </div>
  );
}

/** How far the price has moved against a year ago, in words. */
function YearOnYear({ percent }: { readonly percent: number }) {
  const t = useTranslations('recurring.price');
  const format = useFormatter();
  if (percent === 0) return <p className="font-medium">{t('same')}</p>;
  const size = format.number(Math.abs(percent) / 100, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  return <p className="font-medium">{t(percent > 0 ? 'up' : 'down', { percent: size })}</p>;
}

/** The new price as the user typed it, which must be an amount the currency can hold. */
function newPriceSchemaFor(currency: string) {
  return z.object({
    amount: z.string().refine((text) => (minorUnitsOfAmountText(text, currency) ?? -1) >= 0),
  });
}

function NewPriceForm({
  record,
  cost,
  currency,
}: RecordPriceHistoryProps & { readonly currency: string }) {
  const t = useTranslations('recurring.price');
  const save = useRecordPriceChange(record, cost);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<{ amount: string }>({
    resolver: zodResolver(newPriceSchemaFor(currency)),
    defaultValues: { amount: '' },
  });

  function submit({ amount }: { amount: string }): void {
    const minorUnits = minorUnitsOfAmountText(amount, currency);
    if (minorUnits === undefined) return;
    save.mutate(minorUnits, {
      onSuccess: () => {
        reset();
      },
    });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(submit)(event)}
      className="max-w-xl space-y-3"
    >
      {save.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      <FormField
        label={t('newPrice')}
        hint={t('newPriceHint', { currency })}
        inputMode="decimal"
        autoComplete="off"
        error={errors.amount ? t('invalid') : undefined}
        {...register('amount')}
      />
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? t('saving') : t('save')}
      </Button>
    </form>
  );
}
