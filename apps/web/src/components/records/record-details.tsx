'use client';

import type { RecordView, TypeDefinition } from '@omniva/schemas';
import { List } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useAmountText } from '@/components/costs/use-amount-text';
import { SectionCard } from '@/components/ui/section-card';
import { useFieldValueFormat } from './use-field-value-format';
import { useTypeWording } from './use-type-wording';

/** The id the Jump to chips lead to. */
export const DETAILS_ID = 'record-details';

interface Detail {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

/**
 * What the record holds besides its Key dates: its Type's fields that are filled in, then its
 * tags and the custom fields its owner added, as plain text (Figma "Card: Details").
 */
export function RecordDetails({
  record,
  type,
  isExtrasOnly = false,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
  /** Leaves out the Type's own fields, which the page shows elsewhere (a Trip's). */
  readonly isExtrasOnly?: boolean;
}) {
  const t = useTranslations('records');
  const details = useDetails(record, type, isExtrasOnly);
  // A card of what the page has no other place for says nothing while there is nothing to say.
  if (isExtrasOnly && details.length === 0) return null;

  return (
    <SectionCard
      id={DETAILS_ID}
      title={t('page.details')}
      icon={List}
      className="scroll-mt-6 gap-2.5"
    >
      {details.length === 0 ? (
        <p className="text-muted-foreground">{t('page.noDetails')}</p>
      ) : (
        <dl className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2">
          {details.map(({ key, label, value }) => (
            <div key={key} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-secondary text-faint-foreground">{label}</dt>
              <dd className="text-label break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </SectionCard>
  );
}

function useDetails(
  record: RecordView,
  type: TypeDefinition | undefined,
  isExtrasOnly: boolean,
): readonly Detail[] {
  const t = useTranslations('records');
  const wording = useTypeWording();
  const formatValue = useFieldValueFormat();
  const amountText = useAmountText();
  const keyDates = type?.keyDateFields ?? [];
  // The currency of an amount reads inside the amount ("€21,400"), so it needs no row of its own.
  const currencies = (type?.moneyFields ?? [])
    .filter(({ amountField }) => record.fields[amountField] !== undefined)
    .map(({ currencyField }) => currencyField);

  const ofType = (isExtrasOnly ? [] : (type?.fields ?? []))
    .filter(({ key }) => record.fields[key] !== undefined)
    .filter(({ key }) => !keyDates.includes(key) && !currencies.includes(key))
    .map(({ key, kind }): Detail => {
      const value = record.fields[key] ?? '';
      return {
        key,
        label: wording.fieldLabel(record.typeKey, key),
        value: amountText(type, record.fields, key, value) ?? formatValue(kind, value),
      };
    });
  const tags: readonly Detail[] =
    record.tags.length === 0
      ? []
      : [{ key: 'tags', label: t('history.field.tags'), value: record.tags.join(', ') }];
  const custom = record.customFields.map(({ label, value }): Detail => ({
    key: `custom:${label}`,
    label,
    value: String(value),
  }));
  return [...ofType, ...tags, ...custom];
}
