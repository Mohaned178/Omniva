import type { RecordView } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * Marking a Task done and reopening it (spec H6 116), wherever a Task is listed. Both refresh
 * everything that shows records, so the Overview, the Task's page and its area follow.
 */
export function useTaskSteps() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) });

  const markDone = useMutation({
    mutationFn: async (recordId: string): Promise<RecordView> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/done', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The task could not be marked done');
      return data;
    },
    onSettled: refresh,
  });
  const reopen = useMutation({
    mutationFn: async (recordId: string): Promise<RecordView> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/reopen', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The task could not be reopened');
      return data;
    },
    onSettled: refresh,
  });
  return { markDone, reopen };
}
