/**
 * What a spreadsheet cell holds once read: text, a number, or nothing. A date cell has become
 * its ISO date as text, so every cell the import judges is one of these.
 */
export type SpreadsheetCell = string | number | null;

/** The rows of one sheet, heading row first. */
export type SpreadsheetGrid = readonly (readonly SpreadsheetCell[])[];
