'use client';

import { useTranslations } from 'next-intl';
import { QueryStatus } from '@/components/records/query-status';
import { RecurringByArea } from './recurring-by-area';
import { useRecurring } from './recurring-queries';
import { RecurringTotals } from './recurring-totals';
import { RenewalTimeline } from './renewal-timeline';
import { SubscriptionChecklist } from './subscription-checklist';

/** All recurring (GLOSSARY.md): everything the user is committed to on a cycle, in one place. */
export function RecurringPage() {
  const t = useTranslations('recurring');
  const recurring = useRecurring();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">{t('heading')}</h1>
        <p className="text-muted-foreground">{t('intro')}</p>
      </header>
      {recurring.data === undefined ? (
        <QueryStatus isError={recurring.isError} />
      ) : recurring.data.items.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <>
          <RecurringTotals view={recurring.data} />
          <RecurringByArea view={recurring.data} />
          <RenewalTimeline items={recurring.data.items} />
        </>
      )}
      <SubscriptionChecklist />
    </div>
  );
}
