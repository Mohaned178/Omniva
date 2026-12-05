import { readSheet } from 'read-excel-file/node';
import type { SpreadsheetCell, SpreadsheetGrid } from './spreadsheet-grid.js';

/** The cells of the first sheet of an Excel workbook, as the values its file last calculated. */
export async function gridOfXlsx(bytes: Uint8Array): Promise<SpreadsheetGrid> {
  const rows = await readSheet(Buffer.from(bytes));
  return rows.map((row) => row.map(cellOf));
}

/** A date cell is its day, as ISO text, so that it reads the same as a date typed in a CSV. */
function cellOf(value: unknown): SpreadsheetCell {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return null;
}
