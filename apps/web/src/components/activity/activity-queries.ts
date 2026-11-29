import type { WorkspaceActivity } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** Under the records' key, so any change to a record refreshes the timeline. */
const activityKey = (workspaceId: string) => [...recordKeys.all(workspaceId), 'activity'] as const;

/** The workspace's latest changes, newest first. */
export function useActivityTimeline() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: activityKey(workspaceId),
    queryFn: async (): Promise<WorkspaceActivity['entries']> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/activity', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The Activity Timeline could not be loaded');
      return data.entries;
    },
  });
}

/** Undoes a change Omniva made on its own, then refreshes every view of the records. */
export function useUndoAutomaticChange() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (automaticChangeId: string) => {
      const { response } = await api.POST(
        '/v1/workspaces/{workspaceId}/automatic-changes/{automaticChangeId}/undo',
        { params: { path: { workspaceId, automaticChangeId } } },
      );
      if (!response.ok) throw new Error(`Undoing failed with ${String(response.status)}`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
