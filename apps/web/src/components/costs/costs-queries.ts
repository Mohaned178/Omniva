import type { CostOfOwnership, ProjectedMoney } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

/**
 * Under the records' own keys, so any change to a record or a link refreshes what it costs
 * (`recordKeys.all` is their prefix).
 */
const costKey = (workspaceId: string, recordId: string, what: string) =>
  ['records', workspaceId, what, recordId] as const;

/** What the record costs, stating what it includes. */
export function useCostOfOwnership(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: costKey(workspaceId, recordId, 'cost-of-ownership'),
    queryFn: async (): Promise<CostOfOwnership> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
        { params: { path: { workspaceId, recordId } } },
      );
      if (!data) throw new Error('The cost could not be loaded');
      return data;
    },
  });
}

/** The costs an Obligation projects for its cycles ahead. */
export function useProjectedMoney(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: costKey(workspaceId, recordId, 'projected-money'),
    queryFn: async (): Promise<ProjectedMoney['projected']> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/projected-money',
        { params: { path: { workspaceId, recordId } } },
      );
      if (!data) throw new Error('The projected costs could not be loaded');
      return data.projected;
    },
  });
}
