'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  precisionOf,
  precisionOfText,
  valueAfterChangingTo,
  type Precision,
} from './date-precision';
import { ReminderSelect, type ReminderChoice } from './reminder-select';
import { useKeyDateWords } from './use-key-date-words';

interface KeyDateFieldProps {
  readonly label: string;
  /** The record's text for the date: `2027-03-15`, `2027-03`, `missing`, or empty. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
  /** When given, the date's reminder can be chosen with it (spec D23, D47). */
  readonly reminder?: ReminderChoice | undefined;
}

/**
 * A Key date as the user knows it (spec D42): an exact day, a month only, or marked missing,
 * with what they entered said back in plain words so a typo is noticed at once (D46).
 */
export function KeyDateField({
  label,
  value,
  onChange,
  onBlur,
  error,
  reminder,
}: KeyDateFieldProps) {
  const t = useTranslations('keyDates.field');
  const words = useKeyDateWords();
  const id = useId();
  const [precision, setPrecision] = useState<Precision>(precisionOfText(value));
  const wordsId = `${id}-words`;
  const errorId = `${id}-error`;
  const spoken = words(value);

  function changePrecision(next: Precision): void {
    setPrecision(next);
    onChange(valueAfterChangingTo(next, value));
  }

  return (
    <div className="space-y-1.5">
      <Label id={`${id}-label`} htmlFor={`${id}-input`}>
        {label}
      </Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={`${id}-input`}
          type={precision === 'month' ? 'month' : 'date'}
          disabled={precision === 'missing'}
          value={precision === 'missing' ? '' : value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [spoken && wordsId, error && errorId].filter(Boolean).join(' ') || undefined
          }
          className="w-auto min-w-0 flex-1"
        />
        <select
          aria-label={t('precision')}
          aria-describedby={`${id}-label`}
          value={precision}
          onChange={(event) => {
            changePrecision(precisionOf(event.target.value));
          }}
          className="bg-background rounded-md border px-3 py-2 text-base"
        >
          <option value="exact">{t('exact')}</option>
          <option value="month">{t('month')}</option>
          <option value="missing">{t('missing')}</option>
        </select>
      </div>
      {spoken ? (
        <p id={wordsId} aria-live="polite" className="text-muted-foreground text-sm">
          {spoken}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {reminder ? <ReminderSelect labelId={`${id}-label`} reminder={reminder} /> : null}
    </div>
  );
}
