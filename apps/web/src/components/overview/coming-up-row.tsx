'use client';

import { Calendar, Clock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useId, type ReactNode } from 'react';
import { useMoneyFormat } from '@/components/costs/use-money-format';
import { useKeyDatePhrase } from '@/components/key-dates/use-key-date-phrase';
import { useReminderAction } from '@/components/key-dates/key-date-queries';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { useTaskSteps } from '@/components/tasks/task-queries';
import { FormAlert } from '@/components/ui/form-alert';
import { RecordRow } from '@/components/ui/record-row';
import { StatusPill, type PillTone } from '@/components/ui/status-pill';
import { toast } from '@/lib/toast';
import { recordPath } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { SOON_WITHIN_DAYS, type ComingUpRow } from './coming-up-rows';
import { useOverviewDates } from './use-overview-dates';
import type { WorkspaceToday } from './use-workspace-today';

/** The look of a quiet action: a link in words, bold and underlined, with a 44px target. */
export const TEXT_ACTION_CLASS =
  'text-primary-text text-label inline-flex min-h-11 items-center px-1 font-bold underline underline-offset-2 disabled:opacity-60';

interface Status {
  readonly tone: PillTone;
  readonly icon: LucideIcon;
  readonly label: 'soon' | 'later' | 'overdue' | 'passed';
}

/**
 * Soon (a clock) is within a week, Later (a calendar) is further off, and an alert marks what has
 * gone by: Overdue for a Task only, Passed for any other date (GLOSSARY.md, Overdue). Every status
 * has a word and an icon, never colour alone.
 */
function statusOf(row: ComingUpRow): Status {
  if (row.kind === 'task') return { tone: 'destructive', icon: TriangleAlert, label: 'overdue' };
  if (row.daysUntil < 0) return { tone: 'warning', icon: TriangleAlert, label: 'passed' };
  if (row.daysUntil <= SOON_WITHIN_DAYS) return { tone: 'warning', icon: Clock, label: 'soon' };
  return { tone: 'quiet', icon: Calendar, label: 'later' };
}

/** One item of Coming up: the row, which is a link to the record, and what can be done about it. */
export function ComingUpRowItem({
  row,
  workspaceToday,
}: {
  readonly row: ComingUpRow;
  readonly workspaceToday: WorkspaceToday;
}) {
  const t = useTranslations('overview.comingUp');
  const area = useTranslations('modules')(row.module);
  const dates = useOverviewDates(workspaceToday.today);
  const upcomingWords = useUpcomingWords();
  const status = statusOf(row);
  const titleId = useId();

  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
      <RecordRow
        href={recordPath(row.recordId)}
        module={row.module}
        letter={row.recordTitle}
        title={row.recordTitle}
        titleId={titleId}
        secondLine={<SecondLine row={row} area={area} today={workspaceToday} />}
        when={upcomingWords(row.daysUntil, row.precision)}
        exactDate={row.precision === 'month' ? dates.month(row.date) : dates.long(row.date)}
        status={
          <StatusPill tone={status.tone} icon={status.icon}>
            {t(`status.${status.label}`)}
          </StatusPill>
        }
        isCompact
      />
      <RowActions row={row} titleId={titleId} />
    </li>
  );
}

/** "Finance · renews 18 Dec · €412 expected · Reminder sent by email". */
function SecondLine({
  row,
  area,
  today,
}: {
  readonly row: ComingUpRow;
  readonly area: string;
  readonly today: WorkspaceToday;
}) {
  const t = useTranslations('overview.comingUp');
  const reminders = useTranslations('keyDates.attention');
  const wording = useKeyDatePhrase();
  const dates = useOverviewDates(today.today);
  const money = useMoneyFormat();
  const date = row.precision === 'month' ? dates.month(row.date) : dates.short(row.date);

  const parts: ReactNode[] = [area];
  if (row.kind === 'task') {
    parts.push(t('task'), t('wasDue', { date }));
  } else {
    parts.push(t('keyDate', { phrase: wording(row.typeKey, row.fieldKey), date }));
  }
  if (row.amount !== null) {
    parts.push(t('expected', { amount: money(row.amount.minorUnits, row.amount.currency) }));
  }
  if (row.remindedVia !== null) {
    parts.push(
      <span>
        {row.remindedVia === 'email' ? reminders('remindedByEmail') : reminders('reminded')}
      </span>,
    );
  }
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={typeof part === 'string' ? part : 'reminder'}>
          {index === 0 ? null : ' · '}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * What the user can do about a row without opening it. A reminder can be handled or snoozed for a
 * week; an overdue Task can be marked done, with Undo through reopen. Buttons sit beside the row,
 * not in it, since the whole row is one link.
 */
function RowActions({ row, titleId }: { readonly row: ComingUpRow; readonly titleId: string }) {
  if (row.kind === 'task') return <MarkDone row={row} titleId={titleId} />;
  if (row.kind === 'keyDate') return <ReminderActions row={row} titleId={titleId} />;
  return null;
}

function ReminderActions({
  row,
  titleId,
}: {
  readonly row: ComingUpRow;
  readonly titleId: string;
}) {
  const t = useTranslations('keyDates.attention');
  const action = useReminderAction(row);
  return (
    <div className="flex flex-wrap items-center gap-x-3 ps-1">
      {(['handled', 'snoozed'] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          aria-describedby={titleId}
          disabled={action.isPending}
          onClick={() => {
            action.mutate(choice);
          }}
          className={cn(TEXT_ACTION_CLASS)}
        >
          {choice === 'handled' ? t('handled') : t('snooze')}
        </button>
      ))}
      {action.isError ? <FormAlert>{t('actionFailed')}</FormAlert> : null}
    </div>
  );
}

function MarkDone({ row, titleId }: { readonly row: ComingUpRow; readonly titleId: string }) {
  const t = useTranslations('overview.comingUp');
  const { markDone, reopen } = useTaskSteps();
  const title = row.recordTitle;
  return (
    <div className="flex flex-wrap items-center gap-x-3 ps-1">
      <button
        type="button"
        aria-describedby={titleId}
        disabled={markDone.isPending}
        onClick={() => {
          // Awaited rather than given callbacks: marking it done removes the row, and a
          // callback of a mutation whose component is gone would never run.
          void markDone.mutateAsync(row.recordId).then(
            () => {
              toast(t('markedDone', { title }), {
                onUndo: () => {
                  reopen.mutate(row.recordId);
                },
              });
            },
            () => undefined,
          );
        }}
        className={TEXT_ACTION_CLASS}
      >
        {t('markDone')}
      </button>
      {markDone.isError ? <FormAlert>{t('markDoneFailed')}</FormAlert> : null}
    </div>
  );
}
