import { amountTextOf, csvOf, type CsvCell } from '@omniva/domain-rules';
import {
  builtInFieldLabelOf,
  builtInTypeNameOf,
  type RecordView,
  type TypeDefinition,
} from '@omniva/schemas';
import { csvFileNamesOf } from './csv-file-names.js';

const FIXED_HEADERS = ['ID', 'Title', 'State', 'Archived', 'Tags', 'Created', 'Updated'] as const;
const CUSTOM_FIELDS_HEADER = 'Custom fields';
const CUSTOM_TYPE_PREFIX = 'custom_';

/** Where a Type's definition is found: the workspace's own Types, or a built-in one. */
export interface TypeLookup {
  readonly customTypes: readonly TypeDefinition[];
  readonly builtIn: (typeKey: string) => TypeDefinition | undefined;
}

/** One spreadsheet of a Full export: its file name inside `csv/`, and its content. */
export interface RecordCsv {
  readonly fileName: string;
  readonly csv: string;
}

/**
 * One spreadsheet for each Type that has records, named after the Type, with the words and the
 * amounts the app shows (spec story 137). The JSON file beside it keeps the raw values.
 */
export function recordCsvs(
  records: readonly RecordView[],
  types: TypeLookup,
): readonly RecordCsv[] {
  const byType = new Map<string, RecordView[]>();
  for (const record of records) {
    byType.set(record.typeKey, [...(byType.get(record.typeKey) ?? []), record]);
  }
  const named = [...byType.keys()].map((typeKey) => ({
    typeKey,
    name: typeNameOf(typeKey, definitionOf(typeKey, types)),
    isCustom: typeKey.startsWith(CUSTOM_TYPE_PREFIX),
  }));
  const fileNames = csvFileNamesOf(named);
  return named.map(({ typeKey }) => ({
    fileName: fileNames.get(typeKey) ?? `${typeKey}.csv`,
    csv: csvOfType(typeKey, byType.get(typeKey) ?? [], definitionOf(typeKey, types)),
  }));
}

function definitionOf(typeKey: string, types: TypeLookup): TypeDefinition | undefined {
  return types.customTypes.find(({ key }) => key === typeKey) ?? types.builtIn(typeKey);
}

function typeNameOf(typeKey: string, definition: TypeDefinition | undefined): string {
  return definition?.name ?? builtInTypeNameOf(typeKey) ?? typeKey;
}

/** The shown name of a field: its maker's label for a custom Type, the app's words for a built-in. */
function labelOf(
  typeKey: string,
  definition: TypeDefinition | undefined,
  fieldKey: string,
): string {
  const own = definition?.fields.find(({ key }) => key === fieldKey)?.label;
  return own ?? builtInFieldLabelOf(typeKey, fieldKey) ?? fieldKey;
}

/** The Type's own fields in its own order, then any key a record holds that the Type does not. */
function fieldKeysOf(
  records: readonly RecordView[],
  definition: TypeDefinition | undefined,
): readonly string[] {
  const held = new Set(records.flatMap(({ fields }) => Object.keys(fields)));
  const own = (definition?.fields ?? []).map(({ key }) => key).filter((key) => held.has(key));
  const ownKeys = new Set(own);
  return [...own, ...[...held].filter((key) => !ownKeys.has(key)).sort()];
}

function csvOfType(
  typeKey: string,
  records: readonly RecordView[],
  definition: TypeDefinition | undefined,
): string {
  const fieldKeys = fieldKeysOf(records, definition);
  const header = distinct([
    ...FIXED_HEADERS,
    ...fieldKeys.map((key) => labelOf(typeKey, definition, key)),
    CUSTOM_FIELDS_HEADER,
  ]);
  return csvOf(
    header,
    records.map((record): readonly CsvCell[] => [
      record.id,
      record.title,
      record.lifecycleState,
      record.isArchived ? 'yes' : 'no',
      record.tags.join(', '),
      record.createdAt,
      record.updatedAt,
      ...fieldKeys.map((key) => cellOf(record, key, definition)),
      record.customFields.map(({ label, value }) => `${label}: ${String(value)}`).join('; '),
    ]),
  );
}

/** A field's value as shown: an amount of money as written, anything else as it is stored. */
function cellOf(record: RecordView, key: string, definition: TypeDefinition | undefined): CsvCell {
  const value = record.fields[key] ?? null;
  const money = definition?.moneyFields?.find(({ amountField }) => amountField === key);
  const currency = money === undefined ? undefined : record.fields[money.currencyField];
  if (typeof value === 'number' && typeof currency === 'string') {
    try {
      return amountTextOf(value, currency);
    } catch {
      return value; // A currency code the platform does not know: the number as stored.
    }
  }
  return value;
}

/** Headers that would read the same get a number, so no column hides behind another. */
function distinct(headers: readonly string[]): readonly string[] {
  const seen = new Map<string, number>();
  return headers.map((header) => {
    const count = (seen.get(header.toLowerCase()) ?? 0) + 1;
    seen.set(header.toLowerCase(), count);
    return count === 1 ? header : `${header} (${String(count)})`;
  });
}
