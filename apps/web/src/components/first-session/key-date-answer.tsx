'use client';

import type { Control } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { KeyDateField } from '@/components/key-dates/key-date-field';
import type { RecordFormOutput, RecordFormValues } from '@/components/records/record-form-schema';

interface KeyDateAnswerProps {
  readonly control: Control<RecordFormValues, unknown, RecordFormOutput>;
  /** The one Key date the Prompt asks about. */
  readonly keyDateField: string;
  readonly label: string;
  /** The message for the date's current error, already translated. */
  readonly error: string | undefined;
}

/** The Prompt's one date, with the reminder Omniva will set for it said in plain words (spec B23). */
export function KeyDateAnswer({ control, keyDateField, label, error }: KeyDateAnswerProps) {
  const t = useTranslations('firstSession.prompt');
  return (
    <Controller
      control={control}
      name={`fields.${keyDateField}`}
      render={({ field }) => (
        <Controller
          control={control}
          name={`reminders.${keyDateField}`}
          render={({ field: reminder }) => (
            <div className="space-y-2">
              <KeyDateField
                label={label}
                value={typeof field.value === 'string' ? field.value : ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={error}
                reminder={{ daysBefore: reminder.value, onChange: reminder.onChange }}
              />
              <p aria-live="polite" className="text-muted-foreground text-sm">
                {reminder.value === ''
                  ? t('noReminder')
                  : t('reminderNote', { days: Number(reminder.value) })}
              </p>
            </div>
          )}
        />
      )}
    />
  );
}
