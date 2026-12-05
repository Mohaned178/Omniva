import { csvOf, type CsvCell } from '@omniva/domain-rules';
import type { RecordView } from '@omniva/schemas';

const FIXED_COLUMNS = ['id', 'title', 'state', 'archived', 'tags', 'created', 'updated'] as const;
const CUSTOM_FIELDS_COLUMN = 'custom fields';

/** One spreadsheet for each Type that has records, keyed by the Type's key. */
export function recordCsvs(records: readonly RecordView[]): ReadonlyMap<string, string> {
  const byType = new Map<string, RecordView[]>();
  for (const record of records) {
    byType.set(record.typeKey, [...(byType.get(record.typeKey) ?? []), record]);
  }
  return new Map([...byType].map(([typeKey, ofType]) => [typeKey, csvOfType(ofType)]));
}

function csvOfType(records: readonly RecordView[]): string {
  const fieldKeys = [...new Set(records.flatMap(({ fields }) => Object.keys(fields)))].sort();
  const header = [...FIXED_COLUMNS, ...fieldKeys, CUSTOM_FIELDS_COLUMN];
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
      ...fieldKeys.map((key) => record.fields[key] ?? null),
      record.customFields.map(({ label, value }) => `${label}: ${String(value)}`).join('; '),
    ]),
  );
}
