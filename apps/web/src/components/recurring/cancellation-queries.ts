import type { CancellationStarted, RecordView } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * The steps of a cancellation (GLOSSARY.md, Cancellation). Each refreshes everything that shows
 * the record: its page, its history, All recurring and its price history. A step the record is
 * not in a state for is refused with a conflict, and refreshing shows where it really stands.
 */
export function useCancellationSteps(recordId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const params = { path: { workspaceId, recordId } };
  const refresh = () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) });

  const start = useMutation({
    mutationFn: async (): Promise<CancellationStarted> => {
      const { data } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation',
        {
          params,
        },
      );
      if (!data) throw new Error('The cancellation could not be started');
      return data;
    },
    onSettled: refresh,
  });
  const confirm = useMutation({
    mutationFn: async (): Promise<RecordView> => {
      const { data } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/confirm',
        { params },
      );
      if (!data) throw new Error('The cancellation could not be confirmed');
      return data;
    },
    onSettled: refresh,
  });
  const withdraw = useMutation({
    mutationFn: async (): Promise<RecordView> => {
      const { data } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/withdraw',
        { params },
      );
      if (!data) throw new Error('The cancellation could not be withdrawn');
      return data;
    },
    onSettled: refresh,
  });
  return { start, confirm, withdraw };
}
