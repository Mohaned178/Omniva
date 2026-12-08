import type { WorkspaceActivity } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** Under the records' key, so any change to a record refreshes the timeline. */
const activityKey = (workspaceId: string, limit: number | undefined) =>
  [...recordKeys.all(workspaceId), 'activity', limit] as const;

/**
 * The workspace's latest changes, newest first: as many as the API gives by default, or the
 * `limit` newest (the Overview's "What changed" asks for three).
 */
export function useActivityTimeline(options: { readonly limit?: number } = {}) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: activityKey(workspaceId, options.limit),
    queryFn: async (): Promise<WorkspaceActivity['entries']> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/activity', {
        params: {
          path: { workspaceId },
          ...(options.limit !== undefined && { query: { limit: options.limit } }),
        },
      });
      if (!data) throw new Error('The Activity Timeline could not be loaded');
      return data.entries;
    },
  });
}

const CONFLICT = 409;

/** The API refused an undo: the change was undone already, or the record changed after it. */
export class UndoRefusedError extends Error {
  constructor() {
    super('The change can no longer be undone');
  }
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
      if (response.status === CONFLICT) throw new UndoRefusedError();
      if (!response.ok) throw new Error(`Undoing failed with ${String(response.status)}`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
