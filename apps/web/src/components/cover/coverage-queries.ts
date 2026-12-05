import type { Coverage } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

/**
 * Under the records' own keys, so any change to a record or a link refreshes what covers it
 * (`recordKeys.all` is their prefix).
 */
const coverageKey = (workspaceId: string, recordId: string) =>
  ['records', workspaceId, 'coverage', recordId] as const;

/** What may cover the record through where it is, and the policies that overlap on it. */
export function useCoverage(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: coverageKey(workspaceId, recordId),
    queryFn: async (): Promise<Coverage> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/coverage', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The cover could not be loaded');
      return data;
    },
  });
}
