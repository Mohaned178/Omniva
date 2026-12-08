'use client';

import { type ComponentProps, type Ref, useId } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const DIGITS = 6;

/** What a code field keeps: the digits, however they were typed or pasted ("482 913"). */
export function digitsOnly(value: string): string {
  return value.replaceAll(/\D/g, '').slice(0, DIGITS);
}

interface CodeInputProps extends Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'id'> {
  readonly label: string;
  /** What has been typed so far, to draw in the boxes. */
  readonly value: string;
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
}

/**
 * The 6-digit code from an authenticator app, drawn as six boxes (Figma "Second step") but one
 * real input: it has one label, takes a paste or a one-time-code autofill whole, and a screen
 * reader meets a single field. The input lies over the boxes with its text hidden.
 */
export function CodeInput({ label, value, error, onChange, ...inputProps }: CodeInputProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const active = Math.min(value.length, DIGITS - 1);
  return (
    <div className="flex flex-col gap-[18px]">
      <Label htmlFor={id} className="text-label">
        {label}
      </Label>
      <div className="group relative h-14 w-[328px] max-w-full">
        <div aria-hidden="true" className="flex gap-2">
          {Array.from({ length: DIGITS }, (_, index) => (
            <span
              key={index}
              className={cn(
                'bg-card border-outline font-display text-card-title flex h-14 w-12 min-w-0 shrink items-center justify-center rounded-md border-2',
                index === active &&
                  'group-focus-within:border-primary group-focus-within:border-[3px]',
                error && 'border-destructive bg-destructive-tint/40',
              )}
            >
              {value[index]}
            </span>
          ))}
        </div>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={DIGITS * 2}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            event.target.value = digitsOnly(event.target.value);
            onChange?.(event);
          }}
          className="absolute inset-0 size-full rounded-md bg-transparent outline-none focus-visible:outline-none text-transparent caret-transparent selection:bg-transparent"
          {...inputProps}
        />
      </div>
      {error ? (
        <p id={errorId} className="text-secondary text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
