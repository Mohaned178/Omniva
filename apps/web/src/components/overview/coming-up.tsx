'use client';

import { Clock } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { comingUpRows } from './coming-up-rows';
import { ComingUpRowItem } from './coming-up-row';
import { DatesToFind } from './dates-to-find';
import { useOverview } from './overview-queries';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * Coming up (frontend plan §4): every attention item the decision card is not asking about, as
 * rows sorted by date, with the dates still to find at the foot. A reminder stays here until the
 * user marks it handled (spec D52). On a phone it is a plain heading and rows, without the card.
 */
export function ComingUp() {
  const t = useTranslations('overview.comingUp');
  const overview = useOverview();
  const workspaceToday = useWorkspaceToday();
  const rows =
    overview.data === undefined
      ? []
      : comingUpRows(overview.data.attention, overview.data.decision);

  return (
    <SectionCard
      title={t('heading')}
      icon={Clock}
      className="max-md:gap-4 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none"
    >
      {overview.data === undefined ? (
        <QueryStatus isError={overview.isError} shape="rows" />
      ) : (
        <>
          <p className="text-secondary text-muted-foreground max-md:sr-only">{t('intro')}</p>
          {rows.length === 0 ? <p className="text-muted-foreground">{t('empty')}</p> : null}
          {rows.length > 0 ? (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
              {rows.map((row) => (
                <ComingUpRowItem key={row.key} row={row} workspaceToday={workspaceToday} />
              ))}
            </ul>
          ) : null}
          <DatesToFind items={overview.data.attention.missing} />
        </>
      )}
    </SectionCard>
  );
}
