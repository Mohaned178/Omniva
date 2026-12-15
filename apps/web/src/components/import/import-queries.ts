import {
  CYCLE_TARGET,
  IMPORT_FORMATS,
  ImportBatchSchema,
  ImportPreviewSchema,
  TITLE_TARGET,
  type ImportBatch,
  type ImportFormat,
  type ImportMapping,
  type ImportPreview,
} from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { API_URL } from '@/lib/api';

const PAYLOAD_TOO_LARGE = 413;

/** Why an import call was refused, so the page can say so plainly. */
export class ImportRefused extends Error {
  constructor(readonly reason: 'tooLarge' | 'unreadable' | 'failed') {
    super(`The import was refused: ${reason}`);
  }
}

/** What each kind of spreadsheet's file name ends with: the one list the page and the check share. */
const FILE_EXTENSIONS: Readonly<Record<ImportFormat, string>> = { csv: '.csv', xlsx: '.xlsx' };

/** The file kinds a file input offers, as its `accept` says them. */
export const IMPORT_FILE_ACCEPT = Object.values(FILE_EXTENSIONS).join(',');

/** The kind of spreadsheet a file is by its name, or undefined for anything an import cannot read. */
export function importFormatOf(fileName: string): ImportFormat | undefined {
  const lower = fileName.toLowerCase();
  return IMPORT_FORMATS.find((format) => lower.endsWith(FILE_EXTENSIONS[format]));
}

/** The choice for a column that fills nothing in. */
export const LEAVE_OUT = '';

/** What a spreadsheet's columns fill in, as the API takes it. */
export function mappingOf(targets: readonly string[]): ImportMapping | null {
  const title = targets.indexOf(TITLE_TARGET);
  if (title < 0) return null;
  const cycle = targets.indexOf(CYCLE_TARGET);
  const fields = Object.fromEntries(
    targets.flatMap((target, index) =>
      target === LEAVE_OUT || target === TITLE_TARGET || target === CYCLE_TARGET
        ? []
        : [[target, index] as const],
    ),
  );
  return { title, ...(cycle >= 0 && { cycle }), fields };
}

interface ImportRequest {
  readonly file: File;
  readonly typeKey: string;
  readonly format: ImportFormat;
}

/**
 * Sends the spreadsheet's bytes as the body, which the typed client, speaking JSON, cannot do.
 * What comes back is parsed with the shared schema before the page trusts it.
 */
async function postSpreadsheet(
  workspaceId: string,
  path: string,
  query: URLSearchParams,
  file: File,
): Promise<unknown> {
  const response = await fetch(`${API_URL}/v1/workspaces/${workspaceId}/imports${path}?${query}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (response.status === PAYLOAD_TOO_LARGE) throw new ImportRefused('tooLarge');
  if (!response.ok) {
    throw new ImportRefused(response.status < 500 ? 'unreadable' : 'failed');
  }
  return response.json();
}

function queryOf(
  { typeKey, format }: ImportRequest,
  mapping: ImportMapping | null,
  extra: Record<string, string> = {},
): URLSearchParams {
  return new URLSearchParams({
    typeKey,
    format,
    ...(mapping !== null && { mapping: JSON.stringify(mapping) }),
    ...extra,
  });
}

/** Checks a spreadsheet against a Type without saving anything. */
export function usePreviewImport() {
  const workspaceId = useWorkspaceId();
  return useMutation({
    mutationFn: async ({
      request,
      mapping,
    }: {
      readonly request: ImportRequest;
      readonly mapping: ImportMapping | null;
    }): Promise<ImportPreview> =>
      ImportPreviewSchema.parse(
        await postSpreadsheet(workspaceId, '/preview', queryOf(request, mapping), request.file),
      ),
  });
}

/** Imports a spreadsheet as one batch; sent again with the same key, it changes nothing. */
export function useRunImport() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      request,
      mapping,
      idempotencyKey,
    }: {
      readonly request: ImportRequest;
      readonly mapping: ImportMapping;
      readonly idempotencyKey: string;
    }): Promise<ImportBatch> =>
      ImportBatchSchema.parse(
        await postSpreadsheet(
          workspaceId,
          '',
          queryOf(request, mapping, { idempotencyKey }),
          request.file,
        ),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
