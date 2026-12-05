import type { SpreadsheetGrid } from './spreadsheet-grid.js';

const BYTE_ORDER_MARK = '﻿';
/** Spreadsheets save CSV with a comma, or a semicolon where the comma is the decimal mark, or a tab. */
const DELIMITERS = [',', ';', '\t'] as const;
const QUOTE = '"';

/**
 * The cells of CSV text (RFC 4180): quoted cells may hold the delimiter, line breaks and doubled
 * quotes. A byte-order mark is dropped, and the delimiter is the one the heading row uses most.
 */
export function gridOfCsv(text: string): SpreadsheetGrid {
  const content = text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
  const delimiter = delimiterOf(content);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;

  const endCell = (): void => {
    row.push(cell);
    cell = '';
  };
  const endRow = (): void => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let at = 0; at < content.length; at += 1) {
    const char = content.charAt(at);
    if (isQuoted) {
      if (char !== QUOTE) cell += char;
      else if (content.charAt(at + 1) === QUOTE) {
        cell += QUOTE;
        at += 1;
      } else isQuoted = false;
    } else if (char === QUOTE && cell === '') isQuoted = true;
    else if (char === delimiter) endCell();
    else if (char === '\n') endRow();
    else if (char === '\r') {
      if (content.charAt(at + 1) === '\n') at += 1;
      endRow();
    } else cell += char;
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows.map((cells) => cells.map((value) => (value === '' ? null : value)));
}

/** The delimiter that splits the first line into most cells, ignoring those inside quotes. */
function delimiterOf(content: string): string {
  const firstLine = firstLineOf(content);
  const counts = DELIMITERS.map((delimiter) => ({
    delimiter,
    count: unquotedCount(firstLine, delimiter),
  }));
  return counts.reduce((best, next) => (next.count > best.count ? next : best)).delimiter;
}

function firstLineOf(content: string): string {
  let isQuoted = false;
  for (let at = 0; at < content.length; at += 1) {
    const char = content.charAt(at);
    if (char === QUOTE) isQuoted = !isQuoted;
    if (!isQuoted && (char === '\n' || char === '\r')) return content.slice(0, at);
  }
  return content;
}

function unquotedCount(line: string, delimiter: string): number {
  let isQuoted = false;
  let count = 0;
  for (const char of line) {
    if (char === QUOTE) isQuoted = !isQuoted;
    else if (char === delimiter && !isQuoted) count += 1;
  }
  return count;
}
