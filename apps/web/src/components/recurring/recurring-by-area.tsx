'use client';

import type { RecurringView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useSubtotalText } from './use-subtotal-text';

/** What each area's commitments come to, so a total can be traced to where it comes from. */
export function RecurringByArea({ view }: { readonly view: RecurringView }) {
  const t = useTranslations('recurring.byArea');
  const modules = useTranslations('modules');
  const subtotalText = useSubtotalText();
  const headingId = useId();
  if (view.byArea.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <ul className="space-y-1">
        {view.byArea.map(({ homeModule, monthly, yearly }) => (
          <li key={homeModule}>
            {t('line', {
              area: modules(homeModule),
              monthly: subtotalText(monthly, view.isApproximate),
              yearly: subtotalText(yearly, view.isApproximate),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
