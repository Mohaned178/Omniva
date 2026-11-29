import { setTimeout as sleep } from 'node:timers/promises';
import type { StoredFile } from '@omniva/schemas';
import type { Visitor } from './visitor.js';

const SCAN_TIMEOUT_MS = 20_000;
const SCAN_POLL_MS = 100;

/** A real one-pixel PNG. */
export const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

/** The start of a PDF: what a preview recognises one by. */
export const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

export const TEXT_BYTES = Buffer.from('Remember to renew the lease in March.\n');

/**
 * The industry's harmless test file that every antivirus engine reports as malware. It is
 * built from pieces so that no source file holds it whole, as a scanner on a developer's
 * machine would quarantine that file.
 */
export function eicarTestFile(): Buffer {
  const pieces = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', '$H+H*'];
  return Buffer.from(pieces.join(''));
}

export interface FileUpload {
  readonly name?: string;
  readonly mediaType: string;
  readonly bytes: Uint8Array | ReadableStream<Uint8Array>;
  readonly recordId?: string;
}

/** Uploads a file as the web app does: its bytes as the body, its details in the query. */
export async function uploadFile(
  user: Visitor,
  workspaceId: string,
  { name = 'upload.bin', mediaType, bytes, recordId }: FileUpload,
): Promise<Response> {
  return user.raw('POST', '/v1/workspaces/{workspaceId}/files', {
    params: { workspaceId },
    query: { name, mediaType, ...(recordId !== undefined && { recordId }) },
    bytes,
  });
}

/** Uploads a file that is expected to be accepted, returning it as the API describes it. */
export async function uploadedFile(
  user: Visitor,
  workspaceId: string,
  upload: FileUpload,
): Promise<StoredFile> {
  const response = await uploadFile(user, workspaceId, upload);
  if (response.status !== 201)
    throw new Error(`The upload was refused: ${String(response.status)}`);
  return (await response.json()) as StoredFile;
}

/** Waits for the worker to finish scanning the file, and returns it as it then stands. */
export async function scannedFile(
  user: Visitor,
  workspaceId: string,
  fileId: string,
): Promise<StoredFile> {
  const deadline = Date.now() + SCAN_TIMEOUT_MS;
  for (;;) {
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/files/{fileId}', {
      params: { path: { workspaceId, fileId } },
    });
    if (data && data.status !== 'scanning') return data;
    if (Date.now() > deadline) throw new Error('The file was not scanned in time');
    await sleep(SCAN_POLL_MS);
  }
}
