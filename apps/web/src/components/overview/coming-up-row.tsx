'use client';

import { Calendar, Clock, Ellipsis, TriangleAlert, type RisoIcon } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useKeyDatePhrase } from '@/components/key-dates/use-key-date-phrase';
import { useReminderAction } from '@/components/key-dates/key-date-queries';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { useTaskSteps } from '@/components/tasks/task-queries';
import { useShortAreaName } from '@/components/ui/area-name';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RecordRow } from '@/components/ui/record-row';
import { StatusPill, type PillTone } from '@/components/ui/status-pill';
import { toast } from '@/lib/toast';
import { recordPath } from '@/lib/routes';
import { SOON_WITHIN_DAYS } from '@/components/ui/soon-within-days';
import type { ComingUpRow } from './coming-up-rows';
import { useDayWording } from '@/components/ui/use-day-wording';
import type { WorkspaceToday } from './use-workspace-today';

/** The look of a quiet action: a link in words, bold and underlined, with a 44px target. */
export const TEXT_ACTION_CLASS =
  'text-primary-text text-label inline-flex min-h-11 items-center px-1 font-bold underline underline-offset-2 disabled:opacity-60';

/** Room at a row's end for its "…" button (44px and 4px beside it), so the pill never sits under it. */
const MENU_ROOM_CLASS = 'pe-[54px] max-md:pe-12';

interface Status {
  readonly tone: PillTone;
  readonly icon: RisoIcon;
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
  const dates = useDayWording(workspaceToday.today);
  const upcomingWords = useUpcomingWords();
  const status = statusOf(row);

  return (
    <li className="relative">
      <RecordRow
        href={recordPath(row.recordId)}
        module={row.module}
        letter={row.recordTitle}
        title={row.recordTitle}
        secondLine={<SecondLine row={row} today={workspaceToday} />}
        when={upcomingWords(row.daysUntil, row.precision)}
        exactDate={row.precision === 'month' ? dates.month(row.date) : dates.long(row.date)}
        status={
          <StatusPill tone={status.tone} icon={status.icon}>
            {t(`status.${status.label}`)}
          </StatusPill>
        }
        isCompact
        className={MENU_ROOM_CLASS}
      />
      <RowMenu row={row} />
    </li>
  );
}

/** "Finance · renews 18 Dec · €412 expected · Reminder sent by email". */
function SecondLine({ row, today }: { readonly row: ComingUpRow; readonly today: WorkspaceToday }) {
  const area = useShortAreaName()(row.module);
  const t = useTranslations('overview.comingUp');
  const reminders = useTranslations('keyDates.attention');
  const wording = useKeyDatePhrase();
  const dates = useDayWording(today.today);
  const money = useTidyMoneyFormat();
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
 * What the user can do about a row without opening it, in a small "…" menu at its end: a
 * reminder can be handled or snoozed for a week; an overdue Task can be marked done, with Undo
 * through reopen. The button sits over the row's end padding but outside its link, since the
 * whole row is one link. A line with nothing to do about it has no menu.
 */
function RowMenu({ row }: { readonly row: ComingUpRow }) {
  if (row.kind === 'task') return <TaskMenu row={row} />;
  if (row.kind === 'keyDate') return <ReminderMenu row={row} />;
  return null;
}

function MenuShell({
  title,
  isBusy,
  children,
}: {
  readonly title: string;
  readonly isBusy: boolean;
  readonly children: ReactNode;
}) {
  const t = useTranslations('overview.comingUp');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('rowActions', { title })}
          disabled={isBusy}
          className="text-foreground group absolute end-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center disabled:opacity-60 md:end-1"
        >
          <span className="group-hover:bg-muted group-data-[state=open]:bg-muted inline-flex size-8 items-center justify-center rounded-md md:size-11">
            <Ellipsis aria-hidden="true" focusable="false" size={20} strokeWidth={2} />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ReminderMenu({ row }: { readonly row: ComingUpRow }) {
  const t = useTranslations('keyDates.attention');
  const action = useReminderAction(row);
  function answer(choice: 'handled' | 'snoozed'): void {
    // Awaited, so a failure is told even though the row may be gone by then.
    void action.mutateAsync(choice).catch(() => {
      toast(t('actionFailed'));
    });
  }
  return (
    <MenuShell title={row.recordTitle} isBusy={action.isPending}>
      <DropdownMenuItem
        onSelect={() => {
          answer('handled');
        }}
      >
        {t('handled')}
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          answer('snoozed');
        }}
      >
        {t('snooze')}
      </DropdownMenuItem>
    </MenuShell>
  );
}

function TaskMenu({ row }: { readonly row: ComingUpRow }) {
  const t = useTranslations('overview.comingUp');
  const { markDone, reopen } = useTaskSteps();
  const title = row.recordTitle;
  function markIt(): void {
    // Awaited rather than given callbacks: marking it done removes the row, and a callback of a
    // mutation whose component is gone would never run.
    void markDone.mutateAsync(row.recordId).then(
      () => {
        toast(t('markedDone', { title }), {
          onUndo: () => {
            reopen.mutate(row.recordId);
          },
        });
      },
      () => {
        toast(t('actionFailed'));
      },
    );
  }
  return (
    <MenuShell title={title} isBusy={markDone.isPending}>
      <DropdownMenuItem onSelect={markIt}>{t('markDone')}</DropdownMenuItem>
    </MenuShell>
  );
}
