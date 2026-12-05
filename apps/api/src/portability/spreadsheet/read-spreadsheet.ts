import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, type ImportFormat } from '@omniva/schemas';
import { DomainError } from '../../platform/errors/domain-error.js';
import { SpreadsheetTooLarge } from '../errors/spreadsheet-too-large.js';
import { UnreadableSpreadsheet } from '../errors/unreadable-spreadsheet.js';
import { gridOfCsv } from './csv-grid.js';
import type { SpreadsheetCell, SpreadsheetGrid } from './spreadsheet-grid.js';
import { gridOfXlsx } from './xlsx-grid.js';

/** The most columns an import reads; a spreadsheet wider than any Type needs is not one. */
const MAX_IMPORT_COLUMNS = 100;

/**
 * The first sheet of a spreadsheet as rows of cells, heading row first. A file is untrusted
 * input: it is read within limits of size, rows and columns, and a formula is read as the value
 * its file last calculated, never calculated here.
 */
export async function readSpreadsheet(
  bytes: Uint8Array,
  format: ImportFormat,
): Promise<SpreadsheetGrid> {
  if (bytes.length > MAX_IMPORT_BYTES) throw tooLarge();
  const grid = withoutTrailingBlankRows(await gridOf(bytes, format));
  const [headings] = grid;
  if (headings === undefined || isBlank(headings)) {
    throw new UnreadableSpreadsheet('The spreadsheet has no heading row.');
  }
  if (grid.length - 1 > MAX_IMPORT_ROWS || grid.some((row) => row.length > MAX_IMPORT_COLUMNS)) {
    throw tooLarge();
  }
  return grid;
}

async function gridOf(bytes: Uint8Array, format: ImportFormat): Promise<SpreadsheetGrid> {
  try {
    switch (format) {
      case 'csv':
        return gridOfCsv(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      case 'xlsx':
        return await gridOfXlsx(bytes);
      default: {
        const unknownFormat: never = format;
        throw new Error(`Unknown spreadsheet format ${String(unknownFormat)}`);
      }
    }
  } catch (error) {
    if (error instanceof DomainError) throw error;
    // Why the reader refused is the file's content or structure, so it is not repeated.
    throw new UnreadableSpreadsheet(`The file could not be read as ${format}.`);
  }
}

function withoutTrailingBlankRows(grid: SpreadsheetGrid): SpreadsheetGrid {
  let end = grid.length;
  while (end > 0 && isBlank(grid[end - 1] ?? [])) end -= 1;
  return grid.slice(0, end);
}

function isBlank(row: readonly SpreadsheetCell[]): boolean {
  return row.every((cell) => cell === null || String(cell).trim() === '');
}

function tooLarge(): SpreadsheetTooLarge {
  return new SpreadsheetTooLarge('The spreadsheet is larger than an import reads.');
}
