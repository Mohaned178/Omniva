import { dayOfIso, isoDayOf, weekSnoozeEnd, type DatedKeyDate } from '@omniva/domain-rules';
import type { CalendarDate, KeyDateAttentionItem } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * The Key date occurrence a reminder action is about: the attention list's and the digest's
 * entries both name it. Its precision says what day the date counts as, which limits a snooze.
 */
export type ReminderTarget = Pick<
  KeyDateAttentionItem,
  'recordId' | 'fieldKey' | 'date' | 'precision'
>;

/**
 * What the user does about a date on the attention list (spec D57): mark it handled, snooze it
 * for a week or to a day they choose, or reopen a reminder they handled or snoozed by mistake.
 */
type ReminderAction = 'handled' | 'snoozed' | 'open' | { readonly snoozedUntil: string };

/** The Key date as the reminder rules count it: the day, and whether it is month-only. */
export function datedKeyDateOf({ date, precision }: ReminderTarget): DatedKeyDate {
  return { precision, day: dayOfIso(date) };
}

/** Marks a date's reminder handled, snoozes it, or reopens it, then refreshes the list. */
export function useReminderAction(item: ReminderTarget) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const { today } = useWorkspaceToday();
  return useMutation({
    mutationFn: async (action: ReminderAction) => {
      const { recordId, fieldKey } = item;
      const { response } = await api.PUT(
        '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
        {
          params: { path: { workspaceId, recordId, fieldKey } },
          body: bodyFor(action, item, today),
        },
      );
      if (!response.ok) {
        throw new Error(`The reminder action failed with ${String(response.status)}`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}

function bodyFor(action: ReminderAction, item: ReminderTarget, today: CalendarDate) {
  const { date } = item;
  if (action === 'handled' || action === 'open') return { date, status: action } as const;
  if (action !== 'snoozed') return { date, status: 'snoozed', until: action.snoozedUntil } as const;
  // A week on, or the date itself when a week would pass it; nothing when no day would do.
  const until = weekSnoozeEnd(datedKeyDateOf(item), today);
  if (until === undefined) throw new Error('A reminder for a date that is here cannot be snoozed');
  return { date, status: 'snoozed', until: isoDayOf(until) } as const;
}
