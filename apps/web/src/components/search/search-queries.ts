import type { SaveSmartViewRequest, SearchHit, SearchQuery, SmartView } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

export const searchKeys = {
  all: (workspaceId: string) => ['search', workspaceId] as const,
  results: (workspaceId: string, query: SearchQuery) =>
    ['search', workspaceId, 'results', query] as const,
  views: (workspaceId: string) => ['search', workspaceId, 'views'] as const,
};

/** What a search finds; nothing is asked until there is a question. */
export function useSearch(query: SearchQuery | null) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: searchKeys.results(workspaceId, query ?? { q: '' }),
    enabled: query !== null,
    queryFn: async (): Promise<readonly SearchHit[]> => {
      if (query === null) return [];
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/search', {
        params: {
          path: { workspaceId },
          query: {
            q: query.q,
            ...(query.typeKey !== undefined && { typeKey: query.typeKey }),
            ...(query.tag !== undefined && { tag: query.tag }),
          },
        },
      });
      if (!data) throw new Error('The search could not be run');
      return data.hits;
    },
  });
}

/** The member's own saved searches. */
export function useSmartViews() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: searchKeys.views(workspaceId),
    queryFn: async (): Promise<readonly SmartView[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The saved searches could not be loaded');
      return data.views;
    },
  });
}

export function useSaveSmartView() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: SaveSmartViewRequest): Promise<SmartView> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId } },
        body: {
          name: body.name,
          query: {
            q: body.query.q,
            ...(body.query.typeKey !== undefined && { typeKey: body.query.typeKey }),
            ...(body.query.tag !== undefined && { tag: body.query.tag }),
          },
        },
      });
      if (!data) throw new Error('The search could not be saved');
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: searchKeys.views(workspaceId) }),
  });
}

export function useDeleteSmartView() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (viewId: string): Promise<void> => {
      await api.DELETE('/v1/workspaces/{workspaceId}/smart-views/{viewId}', {
        params: { path: { workspaceId, viewId } },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: searchKeys.views(workspaceId) }),
  });
}
