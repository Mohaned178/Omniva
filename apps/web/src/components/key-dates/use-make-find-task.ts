import type { MissingKeyDateItem, RecordView } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useCreateLink } from '@/components/links/link-queries';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** The Type that every Task is (Productivity). */
const TASK_TYPE_KEY = 'task';

/**
 * Makes a Task to find a missing date and links it to the record (spec D44: "an optional task
 * to find the date"). The Task has no due date of its own; the user sets one when they plan it.
 * Resolves to the Task, so the caller can point to it.
 */
export function useMakeFindTask() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const createLink = useCreateLink();
  return useMutation({
    mutationFn: async ({
      title,
      item,
    }: {
      readonly title: string;
      readonly item: Pick<MissingKeyDateItem, 'recordId'>;
    }): Promise<RecordView> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: { typeKey: TASK_TYPE_KEY, title, fields: {} },
      });
      if (!data) throw new Error('The task could not be made');
      const isLinked = await createLink(data.id, {
        relationship: 'related_to',
        toRecordId: item.recordId,
      });
      if (!isLinked) throw new Error('The task could not be linked');
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
