'use client';

import { History } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { ACTIVITY_PATH, recordPath } from '@/lib/routes';
import { useOverview } from './overview-queries';

/**
 * What changed lately (spec I124): the latest changes to records, with "by Omniva" on what it
 * did itself. D11 gives it Figma's dots and Undo; here it keeps what it did, in its place.
 */
export function RecentChanges() {
  const t = useTranslations('overview.recent');
  const format = useFormatter();
  const overview = useOverview();
  return (
    <SectionCard
      title={t('heading')}
      icon={History}
      action={
        <Link
          href={ACTIVITY_PATH}
          className="text-primary-text font-bold underline underline-offset-2"
        >
          {t('seeAll')}
        </Link>
      }
    >
      {overview.data === undefined ? (
        <QueryStatus isError={overview.isError} shape="rows" />
      ) : (
        <>
          {overview.data.recentChanges.length === 0 ? (
            <p className="text-muted-foreground">{t('empty')}</p>
          ) : null}
          <ul className="space-y-1">
            {overview.data.recentChanges.map((change) => (
              <li key={`${change.recordId}-${change.occurredAt}-${change.action}`}>
                <Link href={recordPath(change.recordId)} className="underline">
                  {change.recordTitle}
                </Link>
                {': '}
                {t(`action.${change.action}`)}
                {change.isAutomatic ? ` ${t('byOmniva')}` : ''}{' '}
                <span className="text-muted-foreground text-sm">
                  {format.dateTime(new Date(change.occurredAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  );
}
