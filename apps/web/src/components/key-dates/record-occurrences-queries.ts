import type { Occurrence } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * A record's occurrences with the day each reminder is snoozed until. It sits under the record
 * keys, so handling, snoozing or reopening a reminder refreshes it with everything else.
 */
export function useRecordOccurrences(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: [...recordKeys.all(workspaceId), 'occurrences', recordId] as const,
    queryFn: async (): Promise<readonly Occurrence[]> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/occurrences',
        {
          params: { path: { workspaceId, recordId } },
        },
      );
      if (!data) throw new Error('The occurrences could not be loaded');
      return data.occurrences;
    },
  });
}
