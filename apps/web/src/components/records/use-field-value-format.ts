import type { FieldKind } from '@omniva/schemas';
import { useFormatter } from 'next-intl';
import { useKeyDateText } from '@/components/key-dates/use-key-date-words';
import { useRecordDateText } from './use-record-date-text';

/** Shows a field's value in the user's locale. */
export function useFieldValueFormat() {
  const format = useFormatter();
  const keyDateText = useKeyDateText();
  const dateText = useRecordDateText();
  return (kind: FieldKind, value: string | number): string => {
    switch (kind) {
      case 'date':
        // A calendar date has no time zone (CODING_STANDARDS §6): read and shown as UTC, so
        // it is the same day everywhere.
        return dateText(String(value));
      case 'datetime':
        return keyDateText(String(value));
      case 'number':
        // Numbers such as a year read wrongly with thousands separators.
        return typeof value === 'number' ? format.number(value, { useGrouping: false }) : value;
      case 'text':
        return String(value);
      default: {
        const unknownKind: never = kind;
        return String(unknownKind);
      }
    }
  };
}
