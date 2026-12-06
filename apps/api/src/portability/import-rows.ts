import {
  RecordTitleSchema,
  TITLE_TARGET,
  implausibleDatesIn,
  recordFieldsSchemaFor,
  type CalendarDate,
  type CreateRecordRequest,
  type FieldKind,
  type ImportMapping,
  type ImportProblem,
  type ImportRowProblem,
  type RecordFields,
  type TypeDefinition,
} from '@omniva/schemas';
import type { z } from 'zod';
import type { SpreadsheetCell, SpreadsheetGrid } from './spreadsheet/spreadsheet-grid.js';

/** A plain number as a spreadsheet writes it: no thousands separator, no decimal comma. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** One data row of the file, checked against the Type; it imports as `request` unless it has problems. */
export interface CheckedRow {
  /** The row's number in the file, counting the heading row as 1. */
  readonly rowNumber: number;
  readonly title: string | null;
  readonly problems: readonly ImportRowProblem[];
  readonly request: CreateRecordRequest;
}

interface RowCheck {
  readonly type: TypeDefinition;
  readonly mapping: ImportMapping;
  readonly today: CalendarDate;
}

/**
 * Every data row of the grid, below its heading row, as the record it would make and what is
 * wrong with it. Preview and import both judge rows here, so what the preview shows is what
 * the import does. A blank row is not a row; a blank cell is a field left empty.
 */
export function checkedRowsOf(grid: SpreadsheetGrid, check: RowCheck): readonly CheckedRow[] {
  return grid.flatMap((cells, index) =>
    index === 0 || isBlank(cells) ? [] : [checkedRow(cells, index + 1, check)],
  );
}

function isBlank(cells: readonly SpreadsheetCell[]): boolean {
  return cells.every((cell) => cell === null);
}

function checkedRow(
  cells: readonly SpreadsheetCell[],
  rowNumber: number,
  { type, mapping, today }: RowCheck,
): CheckedRow {
  const title = titleOf(cells[mapping.title] ?? null);
  const fieldsRead = fieldsOf(type, mapping, cells);
  const { fields } = fieldsRead;
  const problems = [
    ...titleProblems(title),
    ...fieldsRead.problems,
    ...fieldProblems(type, fields, fieldsRead.problems),
    ...typoProblems(type, fields, today),
  ];
  return {
    rowNumber,
    title,
    problems,
    request: { typeKey: type.key, title: title ?? '', fields },
  };
}

function titleOf(cell: SpreadsheetCell): string | null {
  const text = textOf(cell);
  return text === '' ? null : text;
}

function titleProblems(title: string | null): readonly ImportRowProblem[] {
  const result = RecordTitleSchema.safeParse(title ?? '');
  if (result.success) return [];
  const isTooLong = result.error.issues.some(({ code }) => code === 'too_big');
  return [{ target: TITLE_TARGET, problem: isTooLong ? 'too_long' : 'missing' }];
}

interface FieldsRead {
  readonly fields: RecordFields;
  readonly problems: readonly ImportRowProblem[];
}

/** The fields the mapping fills from the row's cells; blank cells leave a field out. */
function fieldsOf(
  type: TypeDefinition,
  mapping: ImportMapping,
  cells: readonly SpreadsheetCell[],
): FieldsRead {
  const fields: Record<string, string | number> = {};
  const problems: ImportRowProblem[] = [];
  for (const { key, kind } of type.fields) {
    const column = mapping.fields[key];
    if (column === undefined) continue;
    const cell = cells[column] ?? null;
    if (cell === null || textOf(cell) === '') continue;
    const value = valueOf(kind, cell);
    if (value === undefined) {
      problems.push({ target: key, problem: kind === 'number' ? 'not_a_number' : 'not_a_date' });
    } else fields[key] = value;
  }
  return { fields, problems };
}

function textOf(cell: SpreadsheetCell): string {
  return cell === null ? '' : String(cell).trim();
}

/**
 * A cell as the value its field holds. Numbers must be plain and dates ISO (`2027-03-15`, or
 * `2027-03` for a month only), as Omniva never guesses whether `03/04` is March or April.
 * Undefined when the cell is not such a value.
 */
function valueOf(kind: FieldKind, cell: SpreadsheetCell): string | number | undefined {
  const text = textOf(cell);
  switch (kind) {
    case 'text':
      return text;
    case 'number':
      return typeof cell === 'number' || PLAIN_NUMBER.test(text) ? Number(text) : undefined;
    case 'date':
    case 'datetime':
      // A number here is a date the file stored as a serial number, which only a date cell reads.
      return typeof cell === 'number' ? undefined : text;
    default: {
      const unknownKind: never = kind;
      throw new Error(`Unknown field kind ${String(unknownKind)}`);
    }
  }
}

/** What the Type's own schema refuses in the fields, for the fields not already refused. */
function fieldProblems(
  type: TypeDefinition,
  fields: RecordFields,
  alreadyFound: readonly ImportRowProblem[],
): readonly ImportRowProblem[] {
  const result = recordFieldsSchemaFor(type).safeParse(fields);
  if (result.success) return [];
  const known = new Set(alreadyFound.map(({ target }) => target));
  return result.error.issues.flatMap((issue) => {
    const key = String(issue.path[0]);
    return known.has(key) ? [] : [{ target: key, problem: problemOf(type, key, issue) }];
  });
}

function problemOf(type: TypeDefinition, key: string, issue: z.core.$ZodIssue): ImportProblem {
  if (issue.code === 'too_big') return 'too_long';
  const kind = type.fields.find((field) => field.key === key)?.kind;
  return kind === 'date' || kind === 'datetime' ? 'not_a_date' : 'invalid';
}

/** Dates that look like typos (spec D45), judged once the dates themselves are sound. */
function typoProblems(
  type: TypeDefinition,
  fields: RecordFields,
  today: CalendarDate,
): readonly ImportRowProblem[] {
  if (!recordFieldsSchemaFor(type).safeParse(fields).success) return [];
  return implausibleDatesIn({ type, fields, today }).map(({ field }) => ({
    target: field,
    problem: 'looks_like_a_typo',
  }));
}
