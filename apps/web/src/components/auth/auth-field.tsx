import { type ComponentProps, type Ref, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Figma's text field: the input is 49px tall, set in the 15px body size. */
export const AUTH_INPUT_CLASS_NAME =
  'text-body placeholder:text-faint-foreground min-h-0 py-[11px]';

interface AuthFieldProps extends ComponentProps<'input'> {
  readonly label: string;
  /** Shown 20px under the field, as in Figma's sign-up and new-password cards. */
  readonly hint?: string | undefined;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
}

/**
 * A labelled input for the auth cards. Its hint and error are announced with it (WCAG 2.2 AA).
 * Paste and password managers are never blocked: the input carries the right `autoComplete` and
 * nothing intercepts what is pasted into it.
 */
export function AuthField({ label, hint, error, className, ...inputProps }: AuthFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id} className="text-label">
          {label}
        </Label>
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(AUTH_INPUT_CLASS_NAME, className)}
          {...inputProps}
        />
        {error ? (
          <p id={errorId} className="text-secondary text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="text-secondary text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </>
  );
}
