'use client';

import type { RecurringView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useDayText } from '@/components/costs/use-day-text';
import { SETTINGS_PATH } from '@/lib/routes';
import { useSubtotalText } from './use-subtotal-text';

/**
 * What the commitments come to a month and a year, saying how many it counts and how many it
 * left out, and how approximate it is, so the figures never have to be taken on trust.
 */
export function RecurringTotals({ view }: { readonly view: RecurringView }) {
  const t = useTranslations('recurring.totals');
  const subtotalText = useSubtotalText();
  const headingId = useId();
  const counted = view.items.filter(({ isCounted }) => isCounted).length;
  const leftOut = view.items.length - counted;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {view.mainCurrency === null ? (
        <p className="text-muted-foreground">
          {t.rich('noMainCurrency', {
            settings: (chunks) => (
              <Link href={SETTINGS_PATH} className="underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : null}
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        <div className="contents">
          <dt className="text-muted-foreground">{t('monthly')}</dt>
          <dd className="text-lg font-medium">{subtotalText(view.monthly, view.isApproximate)}</dd>
        </div>
        <div className="contents">
          <dt className="text-muted-foreground">{t('yearly')}</dt>
          <dd className="text-lg font-medium">{subtotalText(view.yearly, view.isApproximate)}</dd>
        </div>
      </dl>
      <p>{t('counting', { count: counted })}</p>
      {leftOut > 0 ? <p>{t('leftOut', { count: leftOut })}</p> : null}
      {view.isApproximate ? (
        <p className="text-muted-foreground text-sm">{t('approximateNote')}</p>
      ) : null}
      <Conversions conversions={view.conversions} />
    </section>
  );
}

/** The rates behind an approximate total: which, from when, and from whom. */
function Conversions({ conversions }: { readonly conversions: RecurringView['conversions'] }) {
  const t = useTranslations('recurring.totals');
  const dayText = useDayText();
  return conversions.map(({ from, to, rate, publishedOn, source }) => (
    <p key={from} className="text-muted-foreground text-sm">
      {t('conversion', { from, to, rate, date: dayText(publishedOn), source })}
    </p>
  ));
}
