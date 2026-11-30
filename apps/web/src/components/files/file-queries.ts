import type { FileLink, StoredFile } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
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
 * Uploads a file into the workspace, attached to the record when one is given. The file's
 * bytes are the request body, so the typed client, which speaks JSON, is not used.
 */
export async function uploadFile(
  workspaceId: string,
  file: File,
  recordId?: string,
): Promise<StoredFile> {
  const query = new URLSearchParams({
    name: file.name,
    mediaType: file.type === '' ? 'application/octet-stream' : file.type,
    ...(recordId !== undefined && { recordId }),
  });
  const response = await fetch(`${API_URL}/v1/workspaces/${workspaceId}/files?${query}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!response.ok) throw new UploadRefused(response.status === PAYLOAD_TOO_LARGE);
  return (await response.json()) as StoredFile;
}

/** Uploads a file to a record. */
export function useUploadFile(recordId: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<void> => {
      await uploadFile(workspaceId, file, recordId);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: fileKeys.ofRecord(workspaceId, recordId) }),
        // The record's history now says a file was attached.
        queryClient.invalidateQueries({ queryKey: recordKeys.history(workspaceId, recordId) }),
      ]),
  });
}

/** Asks for a fresh download link; they are short-lived, so one is never kept. */
export function useDownloadLink() {
  const workspaceId = useWorkspaceId();
  return useMutation({
    mutationFn: async (fileId: string): Promise<FileLink> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/download-link', {
        params: { path: { workspaceId, fileId } },
      });
      if (!data) throw new Error('The link could not be made');
      return data;
    },
  });
}
