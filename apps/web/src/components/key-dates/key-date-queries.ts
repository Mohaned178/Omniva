import { addCalendarDays, calendarDateOf, isoDayOf } from '@omniva/domain-rules';
import type { KeyDateAttentionItem } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** How far a snooze puts a reminder off: a week, the digest's default rhythm. */
const SNOOZE_DAYS = 7;

/** The Key date occurrence a reminder action is about: the attention list's and the digest's entries both name it. */
type ReminderTarget = Pick<KeyDateAttentionItem, 'recordId' | 'fieldKey' | 'date'>;

/**
 * What the user does about a date on the attention list (spec D57): mark it handled, snooze it
 * for a week or to a day they choose, or reopen a reminder they handled or snoozed by mistake.
 */
type ReminderAction = 'handled' | 'snoozed' | 'open' | { readonly snoozedUntil: string };

/** Marks a date's reminder handled, snoozes it, or reopens it, then refreshes the list. */
export function useReminderAction(item: ReminderTarget) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: ReminderAction) => {
      const { recordId, fieldKey, date } = item;
      const { response } = await api.PUT(
        '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
        {
          params: { path: { workspaceId, recordId, fieldKey } },
          body: bodyFor(action, date),
        },
      );
      if (!response.ok) {
        throw new Error(`The reminder action failed with ${String(response.status)}`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}

function bodyFor(action: ReminderAction, date: string) {
  if (action === 'handled' || action === 'open') return { date, status: action } as const;
  const until = action === 'snoozed' ? aWeekFromToday() : action.snoozedUntil;
  return { date, status: 'snoozed', until } as const;
}

/**
 * A week from today's UTC day. The API counts today in the user's time zone, at most a day
 * either side of UTC, so a week on is always ahead of it.
 */
function aWeekFromToday(): string {
  return isoDayOf(addCalendarDays(calendarDateOf(new Date()), SNOOZE_DAYS));
}
