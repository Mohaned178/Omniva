import type { AreaCard, Calendar, LifeModule, Overview } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** Under the records' key, so any change to a record refreshes what the Overview shows. */
const overviewKey = (workspaceId: string) => [...recordKeys.all(workspaceId), 'overview'] as const;

/** The Overview: what needs attention, a card per area in use, the latest changes. */
export function useOverview() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: overviewKey(workspaceId),
    queryFn: async (): Promise<Overview> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/overview', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The Overview could not be loaded');
      return data;
    },
  });
}

/** Keeps the user's arrangement of area cards, then refreshes the Overview. */
export function useArrangeAreaCards() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (areas: readonly Pick<AreaCard, 'module' | 'isHidden'>[]) => {
      const { response } = await api.PUT('/v1/workspaces/{workspaceId}/overview/area-cards', {
        params: { path: { workspaceId } },
        body: { areas: [...areas] },
      });
      if (!response.ok)
        throw new Error(`Arranging the cards failed with ${String(response.status)}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: overviewKey(workspaceId) }),
  });
}

/** The calendar's Events and Key dates between two days. */
export function useCalendar(
  query: {
    readonly from: string;
    readonly to: string;
    readonly module?: LifeModule;
    readonly typeKey?: string;
  },
  options: { readonly isEnabled?: boolean } = {},
) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    enabled: options.isEnabled ?? true,
    queryKey: [...recordKeys.all(workspaceId), 'calendar', query] as const,
    queryFn: async (): Promise<Calendar> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/calendar', {
        params: { path: { workspaceId }, query },
      });
      if (!data) throw new Error('The calendar could not be loaded');
      return data;
    },
  });
}
