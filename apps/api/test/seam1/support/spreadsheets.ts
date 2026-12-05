import { randomUUID } from 'node:crypto';
import type { ImportBatch, ImportFormat, ImportMapping, ImportPreview } from '@omniva/schemas';
import writeExcelFile from 'write-excel-file/node';
import type { Visitor } from './visitor.js';

/** What a spreadsheet cell holds, as a person types it: text, a number, or a day. */
export type CellValue = string | number | Date | null;

/** A CSV file as a spreadsheet saves it: quoted where a cell needs it, a byte-order mark first. */
export function csvBytes(
  rows: readonly (readonly (string | number | null)[])[],
  { delimiter = ',', byteOrderMark = false } = {},
): Uint8Array {
  const quoted = (cell: string | number | null): string => {
    const text = cell === null ? '' : String(cell);
    return /["\r\n]/.test(text) || text.includes(delimiter)
      ? `"${text.replaceAll('"', '""')}"`
      : text;
  };
  const text = rows.map((row) => row.map(quoted).join(delimiter)).join('\r\n') + '\r\n';
  return new TextEncoder().encode((byteOrderMark ? '﻿' : '') + text);
}

/** An Excel workbook with one sheet; a `Date` is a real date cell, as Excel stores one. */
export async function xlsxBytes(rows: readonly (readonly CellValue[])[]): Promise<Uint8Array> {
  const sheet = rows.map((row) =>
    row.map((cell) =>
      cell instanceof Date ? { value: cell, type: Date, format: 'yyyy-mm-dd' } : cell,
    ),
  );
  return new Uint8Array(await writeExcelFile(sheet as never).toBuffer());
}

export interface SpreadsheetUpload {
  readonly typeKey: string;
  readonly format: ImportFormat;
  readonly bytes: Uint8Array;
  readonly mapping?: ImportMapping;
}

/** Sends a spreadsheet to the preview as the web app does: its bytes as the body. */
export async function previewImport(
  user: Visitor,
  workspaceId: string,
  { typeKey, format, bytes, mapping }: SpreadsheetUpload,
): Promise<Response> {
  return user.raw('POST', '/v1/workspaces/{workspaceId}/imports/preview', {
    params: { workspaceId },
    query: {
      typeKey,
      format,
      ...(mapping !== undefined && { mapping: JSON.stringify(mapping) }),
    },
    bytes,
  });
}

export async function previewedImport(
  user: Visitor,
  workspaceId: string,
  upload: SpreadsheetUpload,
): Promise<ImportPreview> {
  const response = await previewImport(user, workspaceId, upload);
  if (response.status !== 200)
    throw new Error(`The preview was refused: ${String(response.status)}`);
  return (await response.json()) as ImportPreview;
}

/** Sends a spreadsheet to be imported; the same key makes the same import. */
export async function importSpreadsheet(
  user: Visitor,
  workspaceId: string,
  { typeKey, format, bytes, mapping }: SpreadsheetUpload & { readonly mapping: ImportMapping },
  idempotencyKey: string = randomUUID(),
): Promise<Response> {
  return user.raw('POST', '/v1/workspaces/{workspaceId}/imports', {
    params: { workspaceId },
    query: { typeKey, format, mapping: JSON.stringify(mapping), idempotencyKey },
    bytes,
  });
}

export async function importedSpreadsheet(
  user: Visitor,
  workspaceId: string,
  upload: SpreadsheetUpload & { readonly mapping: ImportMapping },
  idempotencyKey?: string,
): Promise<ImportBatch> {
  const response = await importSpreadsheet(user, workspaceId, upload, idempotencyKey);
  if (response.status !== 201)
    throw new Error(`The import was refused: ${String(response.status)}`);
  return (await response.json()) as ImportBatch;
}
