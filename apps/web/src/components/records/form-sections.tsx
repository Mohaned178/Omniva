'use client';

import { parseDateValue, parseRecurrenceRule, suggestedReminderLead } from '@omniva/domain-rules';
import {
  isCurrencyField,
  moneyFieldOf,
  type FieldDefinition,
  type TypeDefinition,
} from '@omniva/schemas';
import { Calendar, List } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { CycleField } from '@/components/recurring/cycle-field';
import { FormField } from '@/components/ui/form-field';
import { SectionCard } from '@/components/ui/section-card';
import { DateTimeField } from './date-time-field';
import { FIELD_KIND_INPUTS } from './field-kind-inputs';
import { FormKeyDate } from './form-key-date';
import { FORM_INPUT_CLASS } from './form-styles';
import { repeatsInForm, type FormGroups, type FormRow } from './form-groups';
import type { RecordFormValues } from './record-form-schema';
import { RemindMeField } from './remind-me-field';
import { useTypeWording } from './use-type-wording';

/** A Type with this field is one the user may cancel, so its reminder leaves time to do it. */
const CANCELLABLE_FIELD = 'howToCancel';
/** The Type whose cycle is a payment cycle, not a renewal ("How often you pay"). */
const PAYMENT_TYPE_KEY = 'loan';

interface SectionProps {
  readonly type: TypeDefinition;
  readonly groups: FormGroups;
  /** Called when the cycle changes, so a reminder that no longer fits is replaced. */
  readonly onCycleChange: (rule: string) => void;
}

/** The first card: the name, what is not a date, the price and its cycle. */
export function BasicsSection({ type, groups, onCycleChange }: SectionProps) {
  const t = useTranslations('records.form');
  const {
    register,
    formState: { errors },
  } = useFormContext<RecordFormValues>();

  return (
    <SectionCard title={t('basics')} icon={List} className="gap-4">
      <FormField
        label={t('name')}
        isRequired
        autoComplete="off"
        className={FORM_INPUT_CLASS}
        error={
          errors.title
            ? errors.title.type === 'too_big'
              ? t('errors.tooLong')
              : t('errors.nameRequired')
            : undefined
        }
        {...register('title')}
      />
      {groups.basics.map((row) => (
        <BasicsRow key={rowKey(row)} type={type} row={row} onCycleChange={onCycleChange} />
      ))}
    </SectionCard>
  );
}

function rowKey(row: FormRow): string {
  switch (row.kind) {
    case 'field':
      return row.field.key;
    case 'money':
      return row.amount.key;
    case 'cycle':
      return 'cycle';
    default: {
      const unknownRow: never = row;
      return String(unknownRow);
    }
  }
}

function BasicsRow({
  type,
  row,
  onCycleChange,
}: {
  readonly type: TypeDefinition;
  readonly row: FormRow;
  readonly onCycleChange: (rule: string) => void;
}) {
  switch (row.kind) {
    case 'field':
      return <TypeField type={type} field={row.field} />;
    case 'money':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <TypeField type={type} field={row.amount} />
          <TypeField type={type} field={row.currency} />
        </div>
      );
    case 'cycle':
      return <CycleRow type={type} onCycleChange={onCycleChange} />;
    default: {
      const unknownRow: never = row;
      return String(unknownRow);
    }
  }
}

/** One of the Type's plain fields: text, a number, an amount or a currency. */
function TypeField({
  type,
  field: { key, kind },
}: {
  readonly type: TypeDefinition;
  readonly field: FieldDefinition;
}) {
  const t = useTranslations('records.form');
  const wording = useTypeWording();
  const {
    register,
    formState: { errors },
  } = useFormContext<RecordFormValues>();
  const { inputType, inputMode, errorMessage } = FIELD_KIND_INPUTS[kind];
  // An amount is typed as a person writes it, so it is text with a decimal keyboard.
  const isAmount = moneyFieldOf(type, key) !== undefined;
  const message = fieldErrorKey(type, key, errorMessage);
  return (
    <FormField
      label={wording.fieldLabel(type.key, key)}
      type={isAmount ? 'text' : inputType}
      autoComplete="off"
      className={FORM_INPUT_CLASS}
      {...(isAmount ? { inputMode: 'decimal' as const } : inputMode !== undefined && { inputMode })}
      error={errors.fields?.[key] ? t(`errors.${message}`) : undefined}
      {...register(`fields.${key}`)}
    />
  );
}

/** Which of the form's error messages a field's problem is told in. */
function fieldErrorKey(
  type: TypeDefinition,
  key: string,
  ofKind: 'tooLong' | 'number' | 'date',
): 'amount' | 'currency' | 'tooLong' | 'number' | 'date' {
  if (moneyFieldOf(type, key) !== undefined) return 'amount';
  if (isCurrencyField(type, key)) return 'currency';
  return ofKind;
}

function CycleRow({
  type,
  onCycleChange,
  variant = 'renewal',
}: {
  readonly type: TypeDefinition;
  readonly onCycleChange: (rule: string) => void;
  readonly variant?: 'renewal' | 'repeats';
}) {
  const tCycle = useTranslations('recurring.cycleField');
  const {
    control,
    formState: { errors },
  } = useFormContext<RecordFormValues>();
  const dateField = type.recurringKeyDateField ?? '';
  const isPayment = type.key === PAYMENT_TYPE_KEY;
  const date = useWatch({ control, name: `fields.${dateField}` });
  return (
    <Controller
      control={control}
      name="cycle"
      render={({ field: cycle }) => (
        <Controller
          control={control}
          name="isAutoRenewing"
          render={({ field: autoRenewing }) => (
            <CycleField
              variant={variant}
              rule={cycle.value}
              onRuleChange={(rule) => {
                cycle.onChange(rule);
                onCycleChange(rule);
              }}
              isAutoRenewing={autoRenewing.value}
              onAutoRenewingChange={autoRenewing.onChange}
              error={
                errors.cycle
                  ? tCycle(
                      variant === 'repeats'
                        ? 'repeatsNeedsDate'
                        : isPayment
                          ? 'needsPaymentDate'
                          : 'needsDate',
                    )
                  : undefined
              }
              isPayment={isPayment}
              needsExactDate={parseDateValue(date ?? '')?.precision !== 'exact'}
            />
          )}
        />
      )}
    />
  );
}

/** The second card: every date of the Type, each Key date with its reminder. */
export function DatesSection({
  type,
  groups,
  onCycleChange,
}: Pick<SectionProps, 'type' | 'groups' | 'onCycleChange'>) {
  const t = useTranslations('records.form');
  return (
    <SectionCard title={t('dates')} icon={Calendar} className="gap-6">
      {groups.dates.map((field) => (
        <Fragment key={field.key}>
          <DateRow type={type} field={field} />
          {repeatsInForm(type) && field.key === type.recurringKeyDateField ? (
            <CycleRow type={type} onCycleChange={onCycleChange} variant="repeats" />
          ) : null}
        </Fragment>
      ))}
    </SectionCard>
  );
}

function DateRow({
  type,
  field: { key, kind },
}: {
  readonly type: TypeDefinition;
  readonly field: FieldDefinition;
}) {
  const t = useTranslations('records.form');
  const tCycle = useTranslations('recurring.cycleField');
  const remind = useTranslations('records.form.remind');
  const wording = useTypeWording();
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<RecordFormValues>();
  const cycle = useWatch({ control, name: 'cycle' });
  const { errorMessage } = FIELD_KIND_INPUTS[kind];
  const label = wording.fieldLabel(type.key, key);
  const fieldError = errors.fields?.[key] ? t(`errors.${errorMessage}`) : undefined;

  if (kind === 'datetime') {
    return (
      <Controller
        control={control}
        name={`fields.${key}`}
        render={({ field }) => (
          <DateTimeField
            label={label}
            value={typeof field.value === 'string' ? field.value : ''}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldError}
          />
        )}
      />
    );
  }
  // Only a date that is a Key date has a reminder and may be given as a month or left missing.
  if (!type.keyDateFields.includes(key)) {
    return (
      <FormField
        label={label}
        type="date"
        className={FORM_INPUT_CLASS}
        error={fieldError}
        {...register(`fields.${key}`)}
      />
    );
  }
  const isRecurring = key === type.recurringKeyDateField;
  const isRenewal = isRecurring && type.cycleCost !== undefined;
  const typeLead = type.defaultReminderRules.find(
    ({ keyDateField }) => keyDateField === key,
  )?.daysBefore;
  const rule = isRecurring ? parseRecurrenceRule(cycle) : undefined;
  const suggested =
    typeLead === undefined ? undefined : suggestedReminderLead({ typeLead, cycle: rule });
  const typePlural = `typePlurals.${type.key}`;
  return (
    <Controller
      control={control}
      name={`fields.${key}`}
      render={({ field }) => (
        <Controller
          control={control}
          name={`reminders.${key}`}
          render={({ field: reminder }) => (
            <FormKeyDate
              label={
                isRenewal ? t(type.key === PAYMENT_TYPE_KEY ? 'nextPayment' : 'nextRenewal') : label
              }
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={field.onChange}
              onBlur={field.onBlur}
              isRenewal={isRenewal}
              error={
                fieldError ?? (errors.reminders?.[key] ? tCycle('reminderTooEarly') : undefined)
              }
            >
              {(labelId) => (
                <RemindMeField
                  describedBy={labelId}
                  daysBefore={reminder.value}
                  onChange={reminder.onChange}
                  suggested={suggested}
                  typesWording={
                    remind.has(typePlural as never)
                      ? remind(typePlural as never)
                      : remind('generalTypes')
                  }
                  isCancellable={type.fields.some(({ key: other }) => other === CANCELLABLE_FIELD)}
                />
              )}
            </FormKeyDate>
          )}
        />
      )}
    />
  );
}
