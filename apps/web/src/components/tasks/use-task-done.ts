import { useTranslations } from 'next-intl';
import { useDayWording } from '@/components/ui/use-day-wording';
import { toast } from '@/lib/toast';
import { useTaskSteps } from './task-queries';

/** The Task field that holds when it is due, and moves on when a repeating Task is done. */
const DUE_FIELD = 'dueOn';

/**
 * Marking a Task done and reopening it, with the words that say what happened and an Undo
 * (spec H116). A repeating Task is not done for good: it moves on to its next due date and
 * stays open, and the message says so. Awaited rather than given callbacks, since marking a
 * Task done can remove the row that asked, and a callback of an unmounted mutation never runs.
 */
export function useTaskDone(task: { readonly id: string; readonly title: string }) {
  const t = useTranslations('tasks');
  const days = useDayWording();
  const { markDone, reopen } = useTaskSteps();
  const { id, title } = task;

  function reopenIt(): void {
    void reopen.mutateAsync(id).then(
      () => undefined,
      () => {
        toast(t('actionFailed'));
      },
    );
  }

  function markIt(): void {
    void markDone.mutateAsync(id).then(
      (done) => {
        const next = done.fields[DUE_FIELD];
        const isRepeating = done.lifecycleState === 'open' && typeof next === 'string';
        toast(
          isRepeating
            ? t('markedDoneNext', { title, date: days.short(next) })
            : t('markedDone', { title }),
          { onUndo: reopenIt },
        );
      },
      () => {
        toast(t('actionFailed'));
      },
    );
  }

  return { markIt, reopenIt, isPending: markDone.isPending || reopen.isPending };
}
