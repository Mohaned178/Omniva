import type { FindDateTask, MissingKeyDateItem } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * Makes a Task to find a missing date and links it to the record (spec D44: "an optional task
 * to find the date"). The server makes the Task and its link in one call, and returns the open
 * one instead when it was made before, so asking twice never makes two. The Task has no due date
 * of its own; the user sets one when they plan it. Resolves to the Task, so the caller can point
 * to it.
 */
export function useMakeFindTask() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      title,
      item,
    }: {
      readonly title: string;
      readonly item: Pick<MissingKeyDateItem, 'recordId' | 'fieldKey'>;
    }): Promise<FindDateTask> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/key-dates/find-task', {
        params: { path: { workspaceId } },
        body: { recordId: item.recordId, fieldKey: item.fieldKey, title },
      });
      if (!data) throw new Error('The task could not be made');
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
