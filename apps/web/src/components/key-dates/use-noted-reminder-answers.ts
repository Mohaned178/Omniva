import { isoDayOf, weekSnoozeEnd } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { useDayWording } from '@/components/ui/use-day-wording';
import { toast } from '@/lib/toast';
import { datedKeyDateOf, useReminderAction, type ReminderTarget } from './key-date-queries';

/**
 * What a row of dates can do about its reminder without opening it: mark it handled or snooze it
 * for a week. Each says what it did in a "Noted" message with Undo, as "Ask me on…" does, so the
 * user is never left guessing what happened to a date (spec D57). A snooze stops at the date, and
 * a date that is today or has passed has none to offer: it can only be handled.
 */
export function useNotedReminderAnswers(row: ReminderTarget & { readonly recordTitle: string }) {
  const t = useTranslations('keyDates.attention');
  const { today } = useWorkspaceToday();
  const dates = useDayWording(today);
  const action = useReminderAction(row);
  const { recordTitle: title } = row;
  const snoozeEnd = weekSnoozeEnd(datedKeyDateOf(row), today);

  function undo(): void {
    action.mutateAsync('open').catch(() => {
      toast(t('undoFailed'));
    });
  }

  // Awaited rather than given callbacks: answering takes the row off the list, and the callbacks
  // of a mutation whose component is gone would never run.
  function note(choice: 'handled' | 'snoozed', message: string): void {
    action.mutateAsync(choice).then(
      () => {
        toast(message, { onUndo: undo });
      },
      () => {
        toast(t('actionFailed'));
      },
    );
  }

  return {
    isBusy: action.isPending,
    /** Whether a week's snooze, or a shorter one up to the date, is possible. */
    canSnooze: snoozeEnd !== undefined,
    handle: () => {
      note('handled', t('notedHandled', { title, date: dates.long(row.date) }));
    },
    snooze: () => {
      if (snoozeEnd === undefined) return;
      note('snoozed', t('notedSnoozed', { title, date: dates.long(isoDayOf(snoozeEnd)) }));
    },
  };
}
