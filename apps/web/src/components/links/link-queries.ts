import type {
  ConnectionSuggestion,
  CreateLinkRequest,
  LinkView,
  RecordView,
} from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** Query keys for links and suggestions, so a change can refresh everything that shows them. */
export const linkKeys = {
  all: (workspaceId: string) => ['links', workspaceId] as const,
  ofRecord: (workspaceId: string, recordId: string) => ['links', workspaceId, recordId] as const,
  suggestions: (workspaceId: string, typeKey: string) =>
    ['connection-suggestions', workspaceId, typeKey] as const,
  records: (workspaceId: string) => ['links', workspaceId, 'records'] as const,
  allSuggestions: (workspaceId: string) => ['connection-suggestions', workspaceId] as const,
};

/** Every link of a record, seen from its side. */
export function useRecordLinks(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: linkKeys.ofRecord(workspaceId, recordId),
    queryFn: async (): Promise<readonly LinkView[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The links could not be loaded');
      return data.links;
    },
  });
}

/** The records in use, from every area, that a link can be made to. */
export function useLinkableRecords() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: linkKeys.records(workspaceId),
    queryFn: async (): Promise<readonly RecordView[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId }, query: { archived: false } },
      });
      if (!data) throw new Error('The records could not be loaded');
      return data.records;
    },
  });
}

/** What Omniva suggests linking a new record of the Type to; none when nothing fits. */
export function useConnectionSuggestions(typeKey: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: linkKeys.suggestions(workspaceId, typeKey),
    queryFn: async (): Promise<readonly ConnectionSuggestion[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/connection-suggestions', {
        params: { path: { workspaceId }, query: { typeKey } },
      });
      if (!data) throw new Error('The suggestions could not be loaded');
      return data.suggestions;
    },
  });
}

/**
 * Links one record to another. Resolves to whether the link was made, and never rejects: a
 * request that never reached the API made no link either, and the caller says so.
 */
export function useCreateLink() {
  const workspaceId = useWorkspaceId();
  return async (fromRecordId: string, body: CreateLinkRequest): Promise<boolean> => {
    try {
      const { response } = await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: fromRecordId } },
        body,
      });
      return response.ok;
    } catch {
      return false;
    }
  };
}

/** Adds and removes links of one record, then refreshes everything that shows them. */
export function useLinkChanges(recordId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const createLink = useCreateLink();
  const refresh = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: linkKeys.all(workspaceId) }),
      // A link is noted on the history of both its records.
      queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
    ]);
  };

  const add = useMutation({
    mutationFn: async (body: CreateLinkRequest) => {
      if (!(await createLink(recordId, body))) throw new Error('The link could not be added');
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (linkId: string) => {
      const { response } = await api.DELETE(
        '/v1/workspaces/{workspaceId}/records/{recordId}/links/{linkId}',
        { params: { path: { workspaceId, recordId, linkId } } },
      );
      if (!response.ok) throw new Error('The link could not be removed');
    },
    onSuccess: refresh,
  });
  return { add, remove };
}
