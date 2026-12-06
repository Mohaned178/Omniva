import type { Capture, CreateCaptureRequest } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

const NOT_FOUND = 404;

export const captureKeys = {
  all: (workspaceId: string) => ['captures', workspaceId] as const,
  inbox: (workspaceId: string) => ['captures', workspaceId, 'inbox'] as const,
  one: (workspaceId: string, captureId: string) =>
    ['captures', workspaceId, 'one', captureId] as const,
};

/** The Captures waiting to be sorted, newest first. */
export function useInbox() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: captureKeys.inbox(workspaceId),
    queryFn: async (): Promise<readonly Capture[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/captures', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The Inbox could not be loaded');
      return data.captures;
    },
  });
}

/** One Capture still in the Inbox; `null` when it is not there (sorted, or never was). */
export function useCapture(captureId: string | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: captureKeys.one(workspaceId, captureId ?? ''),
    enabled: captureId !== undefined,
    queryFn: async (): Promise<Capture | null> => {
      const { data, response } = await api.GET(
        '/v1/workspaces/{workspaceId}/captures/{captureId}',
        {
          params: { path: { workspaceId, captureId: captureId ?? '' } },
        },
      );
      if (response.status === NOT_FOUND) return null;
      if (!data) throw new Error('The capture could not be loaded');
      return data;
    },
  });
}

/** Puts a capture in the Inbox. */
export function useCreateCapture() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateCaptureRequest): Promise<Capture> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/captures', {
        params: { path: { workspaceId } },
        // Only what the user gave is sent, as the generated client's body has no `undefined`.
        body: {
          ...(body.text !== undefined && { text: body.text }),
          ...(body.fileIds !== undefined && { fileIds: body.fileIds }),
          ...(body.hintRecordId !== undefined && { hintRecordId: body.hintRecordId }),
          ...(body.dateHint !== undefined && { dateHint: body.dateHint }),
        },
      });
      if (!data) throw new Error('The capture could not be saved');
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: captureKeys.all(workspaceId) }),
  });
}

interface SuggestionDecision {
  readonly captureId: string;
  readonly suggestionId: string;
}

/** Confirms a suggestion about a Capture, or sets it aside; confirming may make a record. */
export function useDecideSuggestion(decision: 'confirm' | 'dismiss') {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ captureId, suggestionId }: SuggestionDecision): Promise<Capture> => {
      const params = { path: { workspaceId, captureId, suggestionId } };
      const { data } =
        decision === 'confirm'
          ? await api.POST(
              '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/confirm',
              { params },
            )
          : await api.POST(
              '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/dismiss',
              { params },
            );
      if (!data) throw new Error('The suggestion could not be answered');
      return data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: captureKeys.all(workspaceId) }),
        // Confirming may have made a record, such as a trip.
        queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
      ]);
    },
  });
}
