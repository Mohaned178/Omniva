'use client';

import type { AreaCard, ExpiringItem, OverdueTaskItem, RecentChange } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { KeyDateAttentionList } from '@/components/key-dates/attention-list';
import { QueryStatus } from '@/components/records/query-status';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FIRST_SESSION_PATH, modulePath, recordPath } from '@/lib/routes';
import { useArrangeAreaCards, useOverview } from './overview-queries';
import { rearranged, type AreaCardChange } from './rearranged-areas';
import { useDayWords } from './use-day-words';

/**
 * Where a signed-in user lands (spec I124, I125): what needs attention first, then a card for
 * each area they have used, then what changed lately.
 */
export function OverviewPage() {
  const t = useTranslations('overview');
  const overview = useOverview();

  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-semibold">{t('heading')}</h1>
      <KeyDateAttentionList />
      {overview.data === undefined ? (
        <QueryStatus isError={overview.isError} />
      ) : (
        <>
          <OverdueTasks tasks={overview.data.attention.overdueTasks} />
          <ExpiringItems items={overview.data.attention.expiring} />
          <AreaCards areas={overview.data.areas} />
          <RecentChanges changes={overview.data.recentChanges} />
        </>
      )}
    </div>
  );
}

function OverdueTasks({ tasks }: { readonly tasks: readonly OverdueTaskItem[] }) {
  const t = useTranslations('overview.overdue');
  const headingId = useId();
  const day = useDayWords();
  if (tasks.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <ul className="space-y-1">
        {tasks.map((task) => (
          <li key={`${task.recordId}-${task.fieldKey}`}>
            <Link href={recordPath(task.recordId)} className="underline">
              {task.recordTitle}
            </Link>
            {': '}
            {t('item', { days: task.daysOverdue, date: day.long(task.date) })}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExpiringItems({ items }: { readonly items: readonly ExpiringItem[] }) {
  const t = useTranslations('overview.expiring');
  const headingId = useId();
  const day = useDayWords();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={`${item.recordId}-${item.fieldKey}`}>
            <Link href={recordPath(item.recordId)} className="underline">
              {item.recordTitle}
            </Link>
            {': '}
            {t('item', { days: item.daysUntil, date: day.long(item.date) })}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AreaCards({ areas }: { readonly areas: readonly AreaCard[] }) {
  const t = useTranslations('overview.areas');
  const headingId = useId();
  const arrange = useArrangeAreaCards();
  const showing = areas.filter(({ isHidden }) => !isHidden);
  const hidden = areas.filter(({ isHidden }) => isHidden);
  if (areas.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground">{t('none')}</p>
        <Link href={FIRST_SESSION_PATH} className="underline">
          {t('startFirstSession')}
        </Link>
      </div>
    );
  }

  function change(module: AreaCard['module'], what: AreaCardChange): void {
    arrange.mutate(rearranged(areas, module, what));
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {arrange.isError ? <p role="alert">{t('failed')}</p> : null}
      <ul className="grid gap-4 sm:grid-cols-2">
        {showing.map((area, index) => (
          <AreaCardView
            key={area.module}
            area={area}
            isFirst={index === 0}
            isLast={index === showing.length - 1}
            onChange={(what) => {
              change(area.module, what);
            }}
            isBusy={arrange.isPending}
          />
        ))}
      </ul>
      {hidden.length > 0 ? (
        <div className="space-y-2">
          <h3 className="font-medium">{t('hiddenHeading')}</h3>
          <ul className="space-y-1">
            {hidden.map(({ module }) => (
              <HiddenArea
                key={module}
                module={module}
                onShow={() => {
                  change(module, 'show');
                }}
                isBusy={arrange.isPending}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

interface AreaCardViewProps {
  readonly area: AreaCard;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly isBusy: boolean;
  readonly onChange: (change: AreaCardChange) => void;
}

function AreaCardView({ area, isFirst, isLast, isBusy, onChange }: AreaCardViewProps) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(area.module);
  const wording = useTypeWording();
  const day = useDayWords();
  const { nextKeyDate } = area;
  return (
    <li>
      <Card className="h-full gap-3 px-5">
        <h3 className="text-lg font-semibold">
          <Link href={modulePath(area.module)} className="underline">
            {name}
          </Link>
        </h3>
        <p className="text-muted-foreground text-sm">{t('records', { count: area.recordCount })}</p>
        {nextKeyDate === null ? (
          <p className="text-sm">{t('nothingComing')}</p>
        ) : (
          <p className="text-sm">
            {t('next', {
              title: nextKeyDate.recordTitle,
              field: wording.fieldLabel(nextKeyDate.typeKey, nextKeyDate.fieldKey),
              date: day.long(nextKeyDate.date),
            })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="py-1 text-sm"
            disabled={isBusy || isFirst}
            aria-label={t('earlier', { area: name })}
            onClick={() => {
              onChange('earlier');
            }}
          >
            {t('earlierShort')}
          </Button>
          <Button
            variant="outline"
            className="py-1 text-sm"
            disabled={isBusy || isLast}
            aria-label={t('later', { area: name })}
            onClick={() => {
              onChange('later');
            }}
          >
            {t('laterShort')}
          </Button>
          <Button
            variant="outline"
            className="py-1 text-sm"
            disabled={isBusy}
            aria-label={t('hide', { area: name })}
            onClick={() => {
              onChange('hide');
            }}
          >
            {t('hideShort')}
          </Button>
        </div>
      </Card>
    </li>
  );
}

function HiddenArea(props: {
  readonly module: AreaCard['module'];
  readonly isBusy: boolean;
  readonly onShow: () => void;
}) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(props.module);
  return (
    <li className="flex items-center gap-3">
      <span>{name}</span>
      <Button
        variant="outline"
        className="py-1 text-sm"
        disabled={props.isBusy}
        aria-label={t('show', { area: name })}
        onClick={props.onShow}
      >
        {t('showShort')}
      </Button>
    </li>
  );
}

function RecentChanges({ changes }: { readonly changes: readonly RecentChange[] }) {
  const t = useTranslations('overview.recent');
  const format = useFormatter();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {changes.length === 0 ? <p className="text-muted-foreground">{t('empty')}</p> : null}
      <ul className="space-y-1">
        {changes.map((change) => (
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
    </section>
  );
}
