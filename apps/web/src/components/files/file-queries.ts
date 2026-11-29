import type { FileLink, StoredFile } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { API_URL, api } from '@/lib/api';

/** How often the list asks again while a file is still being scanned. */
const SCAN_POLL_MS = 1500;
const PAYLOAD_TOO_LARGE = 413;

export const fileKeys = {
  ofRecord: (workspaceId: string, recordId: string) =>
    ['files', workspaceId, 'record', recordId] as const,
};

/** The files attached to a record, kept fresh until every one has been scanned. */
export function useRecordFiles(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: fileKeys.ofRecord(workspaceId, recordId),
    queryFn: async (): Promise<readonly StoredFile[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/files', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The files could not be loaded');
      return data.files;
    },
    refetchInterval: ({ state }) =>
      state.data?.some(({ status }) => status === 'scanning') === true ? SCAN_POLL_MS : false,
  });
}

/** Why an upload did not go through, so the page can say so plainly. */
export class UploadRefused extends Error {
  constructor(readonly isTooLarge: boolean) {
    super('The upload was refused');
  }
}

/**
 * Uploads a file to a record. The file's bytes are the request body, so the typed client, which
 * speaks JSON, is not used.
 */
export function useUploadFile(recordId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<void> => {
      const query = new URLSearchParams({
        name: file.name,
        mediaType: file.type === '' ? 'application/octet-stream' : file.type,
        recordId,
      });
      const response = await fetch(`${API_URL}/v1/workspaces/${workspaceId}/files?${query}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      if (!response.ok) throw new UploadRefused(response.status === PAYLOAD_TOO_LARGE);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: fileKeys.ofRecord(workspaceId, recordId) }),
        // The record's history now says a file was attached.
        queryClient.invalidateQueries({ queryKey: ['records', workspaceId, 'history', recordId] }),
      ]),
  });
}

export type LinkKind = 'download' | 'preview';

/** Asks for a fresh signed link; they are short-lived, so one is never kept. */
export function useFileLink() {
  const workspaceId = useWorkspaceId();
  return useMutation({
    mutationFn: async ({
      fileId,
      kind,
    }: {
      readonly fileId: string;
      readonly kind: LinkKind;
    }): Promise<FileLink> => {
      const params = { path: { workspaceId, fileId } };
      const { data } =
        kind === 'download'
          ? await api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/download-link', { params })
          : await api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/preview-link', { params });
      if (!data) throw new Error('The link could not be made');
      return data;
    },
  });
}
