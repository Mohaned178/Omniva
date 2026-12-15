'use client';

import type { LifecycleState } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTaskDone } from './use-task-done';

/**
 * Room for an open Task row's button, so the text never runs under it. In a narrow row the button
 * gets a line of its own under the text; once the row is wide enough for the title and its second
 * line in full, it sits at the row's end. The row sits in an `@container relative` box.
 */
export const TASK_ROW_ROOM_CLASS = 'pb-16 @[620px]:pb-2 @[620px]:pe-32';
const TASK_ROW_PLACE_CLASS =
  'absolute bottom-3 start-[70px] @[620px]:start-auto @[620px]:end-2.5 @[620px]:top-1/2 @[620px]:bottom-auto @[620px]:-translate-y-1/2';

/** What a Task's row or page offers: Mark done while it is open, Reopen once it is done. */
export function TaskDoneButton({
  task,
  isOnRow = false,
}: {
  readonly task: {
    readonly id: string;
    readonly title: string;
    readonly lifecycleState: LifecycleState | null;
  };
  /** Set over the end of a record row (see `TASK_ROW_ROOM_CLASS`); off, it is a plain button. */
  readonly isOnRow?: boolean;
}) {
  const t = useTranslations('tasks');
  const { markIt, reopenIt, isPending } = useTaskDone(task);
  const { title } = task;
  if (task.lifecycleState !== 'open' && task.lifecycleState !== 'done') return null;
  const isOpen = task.lifecycleState === 'open';
  return (
    <Button
      variant="outline"
      aria-label={t(isOpen ? 'markDoneLabel' : 'reopenLabel', { title })}
      disabled={isPending}
      onClick={isOpen ? markIt : reopenIt}
      className={cn(isOnRow && cn(TASK_ROW_PLACE_CLASS, 'px-3.5 py-1.5'))}
    >
      {t(isOpen ? 'markDone' : 'reopen')}
    </Button>
  );
}
