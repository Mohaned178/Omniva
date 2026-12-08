'use client';

import { formatTimedValue, parseTimedValue } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { deviceTimeZone, timeZonesOffered } from '@/components/settings/time-zones';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { FORM_INPUT_CLASS } from './form-styles';

const MINUTES_PER_HOUR = 60;
const TWO_DIGITS = 2;

interface DateTimeFieldProps {
  readonly label: string;
  /** The record's text: a day alone (`2027-03-26`), a timed start, or empty. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
}

/** The three parts a start is entered in. */
interface Parts {
  readonly day: string;
  readonly time: string;
  readonly timeZone: string;
}

/**
 * A day, optionally with a time of day and the time zone it is in (a booking's start). The
 * time zone is kept with the start so it never moves when the user travels (GLOSSARY.md, Timed
 * Event); with no time, the start is the whole day.
 */
export function DateTimeField({ label, value, onChange, onBlur, error }: DateTimeFieldProps) {
  const t = useTranslations('records.form.dateTime');
  const id = useId();
  const [parts, setParts] = useState<Parts>(() => partsOf(value));
  const errorId = `${id}-error`;

  function change(next: Partial<Parts>): void {
    const changed = { ...parts, ...next };
    setParts(changed);
    onChange(textOf(changed));
  }

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${id}-day`}>{label}</Label>
      <div className="flex flex-wrap items-end gap-2">
        <Input
          id={`${id}-day`}
          type="date"
          value={parts.day}
          onChange={(event) => {
            change({ day: event.target.value });
          }}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`${FORM_INPUT_CLASS} w-auto min-w-0 flex-1`}
        />
        <div className="space-y-1">
          <Label htmlFor={`${id}-time`} className="text-sm">
            {t('time')}
          </Label>
          <Input
            id={`${id}-time`}
            type="time"
            value={parts.time}
            onChange={(event) => {
              change({ time: event.target.value });
            }}
            onBlur={onBlur}
            className={`${FORM_INPUT_CLASS} w-auto`}
          />
        </div>
        {parts.time === '' ? null : (
          <div className="space-y-1">
            <Label htmlFor={`${id}-zone`} className="text-sm">
              {t('timeZone')}
            </Label>
            <Select
              id={`${id}-zone`}
              value={parts.timeZone}
              onChange={(event) => {
                change({ timeZone: event.target.value });
              }}
              onBlur={onBlur}
              className={`${FORM_INPUT_CLASS} w-auto`}
            >
              {timeZonesOffered(parts.timeZone).map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {error ? (
        <p id={errorId} className="text-secondary text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Splits the record's text into the inputs' parts; a new start is in the device's time zone. */
function partsOf(value: string): Parts {
  const timed = parseTimedValue(value);
  if (timed === undefined) return { day: value, time: '', timeZone: deviceTimeZone() };
  const { year, month, day } = timed.date;
  return {
    day: `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`,
    time: `${pad(Math.floor(timed.minuteOfDay / MINUTES_PER_HOUR))}:${pad(timed.minuteOfDay % MINUTES_PER_HOUR)}`,
    timeZone: timed.timeZone,
  };
}

/** The record's text for the parts: nothing without a day, the day alone without a time. */
function textOf({ day, time, timeZone }: Parts): string {
  if (day === '' || time === '') return day;
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  if (
    year === undefined ||
    month === undefined ||
    dayOfMonth === undefined ||
    hour === undefined ||
    minute === undefined
  ) {
    return day;
  }
  return formatTimedValue({
    date: { year, month, day: dayOfMonth },
    minuteOfDay: hour * MINUTES_PER_HOUR + minute,
    timeZone,
  });
}

function pad(number: number): string {
  return String(number).padStart(TWO_DIGITS, '0');
}
