'use client';

import { isoDayOf, keyDateValueOf } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
import { useKeyDateWords } from '@/components/key-dates/use-key-date-words';
import {
  precisionOf,
  precisionOfText,
  valueAfterChangingTo,
  type Precision,
} from '@/components/key-dates/date-precision';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDayWording } from '@/components/ui/use-day-wording';
import { FORM_INPUT_CLASS } from './form-styles';

interface FormKeyDateProps {
  readonly label: string;
  /** The record's text for the date: `2027-03-15`, `2027-03`, `missing`, or empty. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  readonly error?: string | undefined;
  /** Whether the date is a renewal, which the echo says ("Renews in 3 days"). */
  readonly isRenewal: boolean;
  /** The reminder choice that goes with the date, drawn under it. */
  readonly children: (labelId: string) => ReactNode;
}

/**
 * A Key date as the user knows it (spec D42): an exact day, a month only, or marked missing,
 * with what they entered said back in plain words as they type (D46).
 */
export function FormKeyDate({
  label,
  value,
  onChange,
  onBlur,
  error,
  isRenewal,
  children,
}: FormKeyDateProps) {
  const t = useTranslations('keyDates.field');
  const echo = useTranslations('records.form.echo');
  const words = useKeyDateWords();
  const days = useDayWording();
  const id = useId();
  const [precision, setPrecision] = useState<Precision>(precisionOfText(value));
  // Giving the day is the usual case, so the choice of precision is asked for; a date that is
  // not an exact day shows it open.
  const [isPrecisionShown, setIsPrecisionShown] = useState(precision !== 'exact');
  const labelId = `${id}-label`;
  const wordsId = `${id}-words`;
  const errorId = `${id}-error`;
  const spoken = words(value);
  const parsed = keyDateValueOf(value);
  const sentence =
    spoken !== undefined && parsed?.precision === 'exact'
      ? echo(isRenewal ? 'renews' : 'exact', {
          words: isRenewal ? spoken : capitalised(spoken),
          day: days.fullDay(isoDayOf(parsed.date)),
        })
      : spoken;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label id={labelId} htmlFor={`${id}-input`}>
          {label}
        </Label>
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
            [sentence && wordsId, error && errorId].filter(Boolean).join(' ') || undefined
          }
          className={FORM_INPUT_CLASS}
        />
        {sentence ? (
          <p id={wordsId} aria-live="polite" className="text-secondary text-primary-text mt-2.5">
            {sentence}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-secondary text-destructive">
            {error}
          </p>
        ) : null}
        {isPrecisionShown ? (
          <select
            aria-label={t('precision')}
            aria-describedby={labelId}
            value={precision}
            onChange={(event) => {
              const next = precisionOf(event.target.value);
              setPrecision(next);
              onChange(valueAfterChangingTo(next, value));
            }}
            className="bg-card border-border text-secondary w-fit rounded-md border-2 px-2.5 py-1.5"
          >
            <option value="exact">{t('exact')}</option>
            <option value="month">{t('month')}</option>
            <option value="missing">{t('missing')}</option>
          </select>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIsPrecisionShown(true);
            }}
            className="text-primary-text text-label -my-2.5 inline-flex min-h-11 items-center self-start font-bold underline underline-offset-2"
          >
            {t('notSure')}
          </button>
        )}
      </div>
      {children(labelId)}
    </div>
  );
}

function capitalised(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}
