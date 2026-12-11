'use client';

import type { RecurringView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useShortAreaName } from '@/components/ui/area-name';
import { areaInk } from '@/lib/modules';
import { useSubtotalText } from './use-subtotal-text';

/**
 * What each area's commitments come to a month, as tinted chips (Figma "By area"), so a total can
 * be traced to where it comes from. The yearly figure is kept for a screen reader.
 */
export function RecurringByArea({ view }: { readonly view: RecurringView }) {
  const t = useTranslations('recurring.byArea');
  const areaName = useShortAreaName();
  const subtotalText = useSubtotalText();
  const headingId = useId();
  if (view.byArea.length === 0) return null;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        {t('heading')}
      </h2>
      <ul className="flex flex-wrap gap-2.5">
        {view.byArea.map(({ homeModule, monthly, yearly }) => (
          <li
            key={homeModule}
            className="border-outline shadow-card text-label rounded-full border-2 px-3.5 py-2.5"
            style={{ background: areaInk(homeModule, 'tint'), color: areaInk(homeModule, 'deep') }}
          >
            {t('line', {
              area: areaName(homeModule),
              monthly: subtotalText(monthly, view.isApproximate),
            })}
            <span className="sr-only">
              {t('yearlyForReader', { yearly: subtotalText(yearly, view.isApproximate) })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
