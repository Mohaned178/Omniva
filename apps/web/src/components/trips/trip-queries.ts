import type { TripChecks } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

/**
 * Under the records' own keys, so any change to a record or a link refreshes the checks
 * (`recordKeys.all` is their prefix).
 */
const tripChecksKey = (workspaceId: string, recordId: string) =>
  ['records', workspaceId, 'trip-checks', recordId] as const;

/** Where the trip is by date, and the checks for each traveller. */
export function useTripChecks(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: tripChecksKey(workspaceId, recordId),
    queryFn: async (): Promise<TripChecks> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/trip-checks',
        { params: { path: { workspaceId, recordId } } },
      );
      if (!data) throw new Error('The trip checks could not be loaded');
      return data;
    },
  });
}
