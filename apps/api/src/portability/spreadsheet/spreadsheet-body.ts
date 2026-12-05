import { MAX_IMPORT_BYTES } from '@omniva/schemas';
import type { Request } from 'express';
import { SpreadsheetNotRawBytes } from '../errors/spreadsheet-not-raw-bytes.js';
import { SpreadsheetTooLarge } from '../errors/spreadsheet-too-large.js';

/** The one body an import is sent as: the spreadsheet's bytes, whatever kind of file it is. */
export const SPREADSHEET_MEDIA_TYPE = 'application/octet-stream';

/**
 * The request's body as the spreadsheet's raw bytes, read only up to the most an import reads.
 * Express reads a JSON or form body before any handler runs, so a body sent as anything else
 * may no longer be there to read.
 */
export async function spreadsheetBytesOf(request: Request): Promise<Uint8Array> {
  if (typeof request.is(SPREADSHEET_MEDIA_TYPE) !== 'string') {
    throw new SpreadsheetNotRawBytes(`A spreadsheet must be sent as ${SPREADSHEET_MEDIA_TYPE}.`);
  }
  const declared = Number(request.headers['content-length']);
  if (declared > MAX_IMPORT_BYTES) throw tooLarge();

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    total += chunk.length;
    if (total > MAX_IMPORT_BYTES) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function tooLarge(): SpreadsheetTooLarge {
  return new SpreadsheetTooLarge('The spreadsheet is larger than an import reads.');
}
