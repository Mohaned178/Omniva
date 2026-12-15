import type { OverviewDecision } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useReminderAction } from '@/components/key-dates/key-date-queries';
import { useCancellationSteps } from '@/components/recurring/cancellation-queries';
import type { DecisionConfirmation } from './decision-types';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * What the user can answer the decision card with, each through an action that already exists:
 * the reminder's status for a renewal, and the cancellation's steps. Omniva never marks anything
 * cancelled or ended by itself, so each answer is the user's. A confirmation says what happened,
 * with an undo only where one exists.
 */
export function useDecisionAnswers(
  decision: OverviewDecision,
  handlers: {
    readonly onStarted: () => void;
    readonly onAnswered: (confirmation: DecisionConfirmation) => void;
    readonly onFailed: () => void;
  },
) {
  const t = useTranslations('overview.decision.confirmation');
  const { today } = useWorkspaceToday();
  const dates = useDayWording(today);
  // Only a renewal's reminder is acted on, and a renewal is on an exact day.
  const reminder = useReminderAction({ ...decision, precision: 'exact' });
  const { start, confirm, withdraw } = useCancellationSteps(decision.recordId);
  const [hasFailed, setHasFailed] = useState(false);
  const { recordTitle: title } = decision;

  async function answer(act: () => Promise<DecisionConfirmation>): Promise<void> {
    setHasFailed(false);
    handlers.onStarted();
    try {
      handlers.onAnswered(await act());
    } catch {
      setHasFailed(true);
      handlers.onFailed();
    }
  }

  return {
    hasFailed,
    isBusy: reminder.isPending || start.isPending || confirm.isPending || withdraw.isPending,
    /** Keep a renewal: its reminder is handled, so it is not asked about again. */
    keepRenewal: () =>
      answer(async () => {
        await reminder.mutateAsync('handled');
        return { message: t('kept', { title }), undo: () => reminder.mutateAsync('open') };
      }),
    /** Cancel a renewal: starts a cancellation, which marks it Ending and makes a Task. */
    startCancelling: () =>
      answer(async () => {
        await start.mutateAsync();
        return { message: t('cancelling', { title }), undo: () => withdraw.mutateAsync() };
      }),
    /** Ask again on a day the user chooses. */
    askAgainOn: (day: string) =>
      answer(async () => {
        await reminder.mutateAsync({ snoozedUntil: day });
        return {
          message: t('snoozed', { title, date: dates.long(day) }),
          undo: () => reminder.mutateAsync('open'),
        };
      }),
    /** The user says an Ending commitment has ended. */
    confirmEnded: () =>
      answer(async () => {
        await confirm.mutateAsync();
        return { message: t('ended', { title }) };
      }),
    /** The user keeps an Ending commitment after all. */
    keepEnding: () =>
      answer(async () => {
        await withdraw.mutateAsync();
        return { message: t('backInUse', { title }) };
      }),
  };
}
