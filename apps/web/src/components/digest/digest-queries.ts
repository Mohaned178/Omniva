import type { DigestSettings, LatestDigest } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

const digestKey = (workspaceId: string) => ['digest', workspaceId] as const;
const digestSettingsKey = (workspaceId: string) => ['digest-settings', workspaceId] as const;

/** The latest digest sent, with the records it names. */
export function useLatestDigest() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: digestKey(workspaceId),
    queryFn: async (): Promise<LatestDigest> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/digest', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The digest could not be loaded');
      return data;
    },
  });
}

/** How the digest comes: its cadence, connection suggestions and quiet-week line. */
export function useDigestSettings() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: digestSettingsKey(workspaceId),
    queryFn: async (): Promise<DigestSettings> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/digest/settings', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The digest settings could not be loaded');
      return data;
    },
  });
}

/** Saves how the digest comes, then shows it as saved everywhere. */
export function useSaveDigestSettings() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settings: DigestSettings): Promise<DigestSettings> => {
      const { data } = await api.PUT('/v1/workspaces/{workspaceId}/digest/settings', {
        params: { path: { workspaceId } },
        body: settings,
      });
      if (!data) throw new Error('The digest settings could not be saved');
      return data;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(digestSettingsKey(workspaceId), saved);
    },
  });
}
