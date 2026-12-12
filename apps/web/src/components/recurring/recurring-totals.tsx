'use client';

import type { RecurringView } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import type { CalendarDate } from '@omniva/schemas';
import { useDayWording } from '@/components/ui/use-day-wording';
import { areaInk } from '@/lib/modules';
import { SETTINGS_PATH } from '@/lib/routes';
import { useSubtotalText } from './use-subtotal-text';

/** A conversion rate is shown to four places, so a small difference between two rates stays visible. */
const RATE_DECIMALS = 4;

type Subtotal = RecurringView['monthly'];

/**
 * What the commitments come to a month and a year (Figma "At a glance"), always as expected, never
 * as paid. Two tinted cards give the figures and how many were counted; a third says how many were
 * left out, how approximate the figures are and which rates were used, so nothing is taken on trust.
 */
export function RecurringTotals({
  view,
  today,
}: {
  readonly view: RecurringView;
  readonly today: CalendarDate;
}) {
  const t = useTranslations('recurring.totals');
  const subtotalText = useSubtotalText();
  const headingId = useId();
  const counted = view.items.filter(({ isCounted }) => isCounted).length;
  const leftOut = view.items.length - counted;
  const hasNotes =
    leftOut > 0 || view.isApproximate || view.mainCurrency === null || view.conversions.length > 0;

  const figures: readonly { readonly label: string; readonly subtotal: Subtotal }[] = [
    { label: t('monthly'), subtotal: view.monthly },
    { label: t('yearly'), subtotal: view.yearly },
  ];

  return (
    <section
      aria-labelledby={headingId}
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-3"
    >
      <h2 id={headingId} className="sr-only">
        {t('heading')}
      </h2>
      {figures.map(({ label, subtotal }) => (
        <GlanceCard
          key={label}
          eyebrow={t('expected', { cycle: label })}
          figure={subtotalText(subtotal, view.isApproximate)}
          isShort={subtotal.converted !== null && subtotal.unconverted.length === 0}
          note={t('counting', { count: counted })}
        />
      ))}
      {hasNotes ? (
        <div className="bg-paper-raised border-outline shadow-card grid gap-2 rounded-[22px] border-2 p-6">
          {view.mainCurrency === null ? (
            <p className="text-body text-muted-foreground">
              {t.rich('noMainCurrency', {
                settings: (chunks) => (
                  <Link href={SETTINGS_PATH} className="text-primary-text underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          ) : null}
          {leftOut > 0 ? (
            <p className="text-body text-muted-foreground">{t('leftOut', { count: leftOut })}</p>
          ) : null}
          {view.isApproximate ? (
            <p className="text-secondary text-faint-foreground">{t('approximateNote')}</p>
          ) : null}
          <Conversions conversions={view.conversions} today={today} />
        </div>
      ) : null}
    </section>
  );
}

/** One of the tinted cards: an eyebrow, the figure in display type and a quiet line under it. */
function GlanceCard({
  eyebrow,
  figure,
  isShort,
  note,
}: {
  readonly eyebrow: ReactNode;
  readonly figure: string;
  /** A plain amount fits the big size; a sentence about what could not be converted does not. */
  readonly isShort: boolean;
  readonly note: string;
}) {
  return (
    <div
      className="border-outline shadow-card grid gap-1.5 rounded-[22px] border-2 p-6"
      style={{ background: areaInk('finance', 'tint') }}
    >
      <p
        className="text-eyebrow font-extrabold tracking-[0.1em] uppercase"
        style={{ color: areaInk('finance', 'deep') }}
      >
        {eyebrow}
      </p>
      <p
        className={
          isShort
            ? 'font-display text-[40px] leading-[1.05] font-extrabold tracking-tight break-words'
            : 'font-display text-card-title break-words'
        }
      >
        {figure}
      </p>
      <p className="text-secondary text-muted-foreground">{note}</p>
    </div>
  );
}

/** The rates behind an approximate total: which, from when, and from whom. */
function Conversions({
  conversions,
  today,
}: {
  readonly conversions: RecurringView['conversions'];
  readonly today: CalendarDate;
}) {
  const t = useTranslations('recurring.totals');
  const dates = useDayWording(today);
  const format = useFormatter();
  return conversions.map(({ from, to, rate, publishedOn, source }) => (
    <p key={from} className="text-secondary text-faint-foreground">
      {t('conversion', {
        from,
        to,
        rate: format.number(rate, {
          minimumFractionDigits: RATE_DECIMALS,
          maximumFractionDigits: RATE_DECIMALS,
        }),
        date: dates.short(publishedOn),
        source,
      })}
    </p>
  ));
}
