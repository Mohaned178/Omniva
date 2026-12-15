import { parseRecurrenceRule } from '@omniva/domain-rules';
import { COVER_FILE_CHANGE } from '@omniva/schemas';
import type { ChangedValue, LifecycleState, RecordView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useAmountText } from '@/components/costs/use-amount-text';
import { useTypes } from './record-queries';
import { useFieldValueFormat } from './use-field-value-format';
import { useRecordDateText } from './use-record-date-text';
import { useTypeWording } from './use-type-wording';

const FIELD_CHANGE_PREFIX = 'fields.';
const CUSTOM_FIELD_CHANGE_PREFIX = 'customFields.';
const REMINDER_CHANGE_PREFIX = 'reminderRules.';
const RECURRENCE_CHANGE = 'recurrence';
const AUTO_RENEWING_CHANGE = 'autoRenewing';

/** Names what a history entry changed and shows its values as the record page does. */
export function useChangeWording(record: RecordView) {
  const t = useTranslations('records');
  const reminderT = useTranslations('keyDates.reminder');
  const wording = useTypeWording();
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  const formatValue = useFieldValueFormat();
  const amountText = useAmountText();
  const dateText = useRecordDateText();

  const daysBeforeText = (count: number): string => reminderT('daysBefore', { count });

  function labelOf(field: string): string {
    if (field.startsWith(FIELD_CHANGE_PREFIX)) {
      return wording.fieldLabel(record.typeKey, field.slice(FIELD_CHANGE_PREFIX.length));
    }
    // A custom field is named by the label the user gave it.
    if (field.startsWith(CUSTOM_FIELD_CHANGE_PREFIX)) {
      return field.slice(CUSTOM_FIELD_CHANGE_PREFIX.length);
    }
    if (field.startsWith(REMINDER_CHANGE_PREFIX)) {
      // One Key date needs no naming; a Type with several says which the reminder is for.
      return (type?.keyDateFields.length ?? 0) > 1
        ? t('history.field.reminderFor', {
            field: wording.fieldLabel(record.typeKey, field.slice(REMINDER_CHANGE_PREFIX.length)),
          })
        : t('history.field.reminder');
    }
    if (field === RECURRENCE_CHANGE) return t('history.field.recurrence');
    if (field === AUTO_RENEWING_CHANGE) return t('history.field.autoRenewing');
    if (field === 'tags' || field === 'title' || field === COVER_FILE_CHANGE) {
      return t(`history.field.${field}`);
    }
    return t('history.field.lifecycleState');
  }

  function fieldValueOf(key: string, value: string | number): string {
    if (type?.keyDateFields.includes(key) === true && typeof value === 'string') {
      return dateText(value);
    }
    const amount = amountText(type, record.fields, key, value);
    if (amount !== undefined) return amount;
    const kind = type?.fields.find((definition) => definition.key === key)?.kind;
    return kind === undefined ? String(value) : formatValue(kind, value);
  }

  function valueOf(field: string, value: ChangedValue): string {
    if (field.startsWith(REMINDER_CHANGE_PREFIX)) {
      return typeof value === 'number' ? daysBeforeText(value) : t('history.noReminder');
    }
    if (field === RECURRENCE_CHANGE) {
      const rule = typeof value === 'string' ? parseRecurrenceRule(value) : undefined;
      return rule === undefined
        ? t('history.noCycle')
        : t('history.cycle', { frequency: rule.frequency, interval: rule.interval });
    }
    if (field === AUTO_RENEWING_CHANGE) return t(value === 'yes' ? 'history.yes' : 'history.no');
    if (value === null) return t('history.nothing');
    if (Array.isArray(value)) return value.join(', ');
    if (field === 'lifecycleState') return t(`lifecycle.${value as LifecycleState}`);
    // The history names the file by its id alone, which says nothing to the user.
    if (field === COVER_FILE_CHANGE) return t('history.coverPhoto');
    if (field.startsWith(FIELD_CHANGE_PREFIX)) {
      return fieldValueOf(field.slice(FIELD_CHANGE_PREFIX.length), value);
    }
    return String(value);
  }

  return { labelOf, valueOf };
}
