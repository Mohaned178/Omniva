'use client';

import { Repeat } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { RecurringByArea } from './recurring-by-area';
import { useRecurring } from './recurring-queries';
import { RecurringTotals } from './recurring-totals';
import { RenewalTimeline } from './renewal-timeline';
import { SubscriptionChecklist } from './subscription-checklist';

/** All recurring (GLOSSARY.md): everything the user is committed to on a cycle, in one place. */
export function RecurringPage() {
  const t = useTranslations('recurring');
  const recurring = useRecurring();
  const workspaceToday = useWorkspaceToday();
  const view = recurring.data;
  const isReady = view !== undefined && workspaceToday.isReady;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
      <PageHeader title={t('heading')} description={t('intro')} />
      {isReady && view.items.length > 0 ? (
        <>
          <RecurringTotals view={view} today={workspaceToday.today} />
          <RecurringByArea view={view} />
        </>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {!isReady ? (
          <QueryStatus isError={recurring.isError} />
        ) : view.items.length === 0 ? (
          <SectionCard title={t('timeline.heading')} icon={Repeat} description={t('empty')} />
        ) : (
          <RenewalTimeline items={view.items} today={workspaceToday.today} />
        )}
        <SubscriptionChecklist />
      </div>
    </div>
  );
}
