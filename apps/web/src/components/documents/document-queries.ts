import type { DocumentView, RecordView } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

export const documentKeys = {
  list: (workspaceId: string, view: DocumentView | undefined) =>
    ['documents', workspaceId, 'list', view ?? 'all'] as const,
};

/** The documents in use, all of them or those of one smart view. */
export function useDocuments(view: DocumentView | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: documentKeys.list(workspaceId, view),
    queryFn: async (): Promise<readonly RecordView[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/documents', {
        params: { path: { workspaceId }, query: view === undefined ? {} : { view } },
      });
      if (!data) throw new Error('The documents could not be loaded');
      return data.records;
    },
  });
}
