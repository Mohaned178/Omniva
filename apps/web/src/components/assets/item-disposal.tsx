'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { minorUnitsOfAmountText } from '@omniva/domain-rules';
import {
  DISPOSAL_METHODS,
  DisposalMethodSchema,
  isKnownCurrency,
  type Disposal,
  type DisposalState,
  type ObligationToAskAbout,
  type RecordView,
} from '@omniva/schemas';
import { CALENDAR_DAY } from './calendar-day';
import { PackageX } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  useConfirmObligationEnded,
  useDispose,
  useDisposal,
  type DisposeBody,
} from './assets-queries';
import { RevealForm } from '@/components/ui/reveal-form';
import { SectionCard } from '@/components/ui/section-card';

const formSchema = z
  .object({
    how: DisposalMethodSchema,
    price: z.string().trim(),
    currency: z.string().trim(),
    disposedOn: z.string().regex(CALENDAR_DAY).or(z.literal('')),
  })
  .refine(
    ({ how, price, currency }) =>
      price === '' ||
      (how === 'sold' &&
        isKnownCurrency(currency) &&
        (minorUnitsOfAmountText(price, currency) ?? -1) >= 0),
    { path: ['price'] },
  );
type FormValues = z.infer<typeof formSchema>;

function requestOf({ how, price, currency, disposedOn }: FormValues): DisposeBody {
  const minorUnits = price === '' ? undefined : minorUnitsOfAmountText(price, currency);
  return {
    how,
    ...(disposedOn !== '' && { disposedOn }),
    ...(minorUnits !== undefined && { salePrice: { minorUnits, currency } }),
  };
}

/**
 * Disposing of an Item, and what follows (spec H2 97–98, GLOSSARY.md, Disposal). Omniva asks about
 * each Obligation linked to it and ends one only when the user says it has really ended.
 */
export function ItemDisposal({ record }: { readonly record: RecordView }) {
  const t = useTranslations('assets.disposal');
  const disposal = useDisposal(record.id);

  return (
    <SectionCard title={t('heading')} icon={PackageX}>
      {disposal.isError ? <p role="alert">{t('failed')}</p> : null}
      {disposal.data === undefined ? null : <DisposalPanel record={record} state={disposal.data} />}
    </SectionCard>
  );
}

/** The form while the Item is owned, and what was said once it is not. */
function DisposalPanel({
  record,
  state: { disposal, toAskAbout },
}: {
  readonly record: RecordView;
  readonly state: DisposalState;
}) {
  if (disposal !== null) {
    return <WhatWasSaid recordId={record.id} disposal={disposal} toAskAbout={toAskAbout} />;
  }
  if (record.lifecycleState !== 'owned') return null;
  return <DisposeOffer recordId={record.id} />;
}

/** The intro and one quiet button; the form opens only when the user says it has gone. */
function DisposeOffer({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('assets.disposal');
  return (
    <>
      <p className="text-muted-foreground">{t('intro')}</p>
      <RevealForm openLabel={t('open')}>
        {(close) => <DisposeForm recordId={recordId} onClose={close} />}
      </RevealForm>
    </>
  );
}

function DisposeForm({
  recordId,
  onClose,
}: {
  readonly recordId: string;
  readonly onClose: () => void;
}) {
  const t = useTranslations('assets.disposal');
  const tReveal = useTranslations('assets.reveal');
  const howId = useId();
  const dispose = useDispose(recordId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { how: 'sold', price: '', currency: '', disposedOn: '' },
  });

  function submit(values: FormValues): void {
    dispose.mutate(requestOf(values));
  }

  return (
    <>
      <form
        noValidate
        aria-label={t('heading')}
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="max-w-xl space-y-3"
      >
        {dispose.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
        <div className="space-y-1.5">
          <Label htmlFor={howId}>{t('how')}</Label>
          <Select id={howId} {...register('how')}>
            {DISPOSAL_METHODS.map((how) => (
              <option key={how} value={how}>
                {t(`methods.${how}`)}
              </option>
            ))}
          </Select>
        </div>
        <FormField
          label={t('price')}
          hint={t('priceHint')}
          inputMode="decimal"
          autoComplete="off"
          error={errors.price ? t('invalid') : undefined}
          {...register('price')}
        />
        <FormField
          label={t('currency')}
          hint={t('currencyHint')}
          autoComplete="off"
          {...register('currency')}
        />
        <FormField
          label={t('disposedOn')}
          type="date"
          error={errors.disposedOn ? t('invalid') : undefined}
          {...register('disposedOn')}
        />
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" disabled={dispose.isPending}>
            {dispose.isPending ? t('saving') : t('save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {tReveal('cancel')}
          </Button>
        </div>
      </form>
    </>
  );
}

/** What the user said, and the questions about what is still linked to the Item. */
function WhatWasSaid({
  recordId,
  disposal,
  toAskAbout,
}: {
  readonly recordId: string;
  readonly disposal: Disposal;
  readonly toAskAbout: readonly ObligationToAskAbout[];
}) {
  const t = useTranslations('assets.disposal');
  const { dated: dayText } = useDayWording();
  const money = useTidyMoneyFormat();
  const askId = useId();
  const confirm = useConfirmObligationEnded(recordId);
  const date = dayText(disposal.disposedOn);

  return (
    <>
      <p className="font-medium">
        {disposal.salePrice === null
          ? t(disposal.how, { date })
          : t('soldFor', {
              date,
              amount: money(disposal.salePrice.minorUnits, disposal.salePrice.currency),
            })}
      </p>
      <p className="text-muted-foreground">{t('stopped')}</p>
      {toAskAbout.length === 0 ? (
        <p>{t('nothingLeft')}</p>
      ) : (
        <div className="space-y-3">
          <h3 id={askId} className="text-lg font-semibold">
            {t('askHeading')}
          </h3>
          <p className="text-muted-foreground">{t('askNote')}</p>
          {confirm.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
          <ul aria-labelledby={askId} className="space-y-3">
            {toAskAbout.map(({ id, title }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span>{t('ask', { title })}</span>
                <Button
                  variant="outline"
                  aria-label={t('confirmLabel', { title })}
                  disabled={confirm.isPending}
                  onClick={() => {
                    confirm.mutate(id);
                  }}
                >
                  {t('confirm')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
