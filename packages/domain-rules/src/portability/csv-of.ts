/** A cell: text, a number, or nothing. */
export type CsvCell = string | number | null;

const LINE_END = '\r\n';
/** What a spreadsheet takes for the start of a formula. */
const FORMULA_STARTS = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * Comma-separated values (RFC 4180) for a spreadsheet to open. Text that would start a formula
 * in a spreadsheet gets a leading apostrophe, so a title someone sent the user cannot run
 * anything; the JSON in the same export keeps every value exactly.
 */
export function csvOf(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  return [header, ...rows].map((row) => row.map(cellOf).join(',')).join(LINE_END) + LINE_END;
}

function cellOf(cell: CsvCell): string {
  if (cell === null) return '';
  const text = typeof cell === 'number' ? String(cell) : neutralised(cell);
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function neutralised(text: string): string {
  return FORMULA_STARTS.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
}
