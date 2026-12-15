'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ReauthenticationSchema, type Reauthentication } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
import { type FieldValues, type UseFormHandleSubmit, useForm } from 'react-hook-form';
import { useAuthErrorMessage } from '@/components/auth/use-auth-error-message';
import { Button } from '@/components/ui/button';
import type { ButtonVariant } from '@/components/ui/button-styles';
import { FormAlert } from '@/components/ui/form-alert';
import {
  proofDefaults,
  proofOf,
  ReauthenticationFields,
  type ReauthenticationProof,
} from './reauthentication-fields';

/** What a sensitive change answered: nothing when it worked, else the API's error code. */
export type ActionOutcome =
  { readonly failed: false } | { readonly failed: true; readonly code?: string | undefined };

/** The outcome of a call through the API client. */
export function outcomeOf(
  response: Response,
  error: { readonly code?: string } | undefined,
): ActionOutcome {
  return response.ok ? { failed: false } : { failed: true, code: error?.code };
}

/** Submits a form's valid values to the change; nothing when the fields are not valid yet. */
export async function submitted<Values extends FieldValues, Output>(
  handleSubmit: UseFormHandleSubmit<Values, Output>,
  event: SyntheticEvent,
  act: (values: Output) => Promise<ActionOutcome>,
): Promise<ActionOutcome | undefined> {
  let outcome: ActionOutcome | undefined;
  await handleSubmit(async (values) => {
    outcome = await act(values);
  })(event);
  return outcome;
}

/**
 * A sensitive change behind Re-authentication: a button opens a short form, owned by the
 * caller, with the change's fields and the proof that it is the user, then makes the change.
 */
export function ProtectedAction({
  label,
  confirmLabel,
  variant = 'outline',
  isSubmitting,
  onSubmit,
  onClose,
  children,
}: {
  readonly label: string;
  readonly confirmLabel: string;
  readonly variant?: ButtonVariant | undefined;
  readonly isSubmitting: boolean;
  readonly onSubmit: (event: SyntheticEvent) => Promise<ActionOutcome | undefined>;
  /** Clears the form once it closes, whether the change was made or not. */
  readonly onClose: () => void;
  /** The change's fields and the proof. */
  readonly children: ReactNode;
}) {
  const t = useTranslations('security');
  const errorMessage = useAuthErrorMessage();
  const [isOpen, setIsOpen] = useState(false);
  const [failure, setFailure] = useState<string>();

  function close(): void {
    setIsOpen(false);
    setFailure(undefined);
    onClose();
  }

  async function submit(event: SyntheticEvent): Promise<void> {
    setFailure(undefined);
    const outcome = await onSubmit(event);
    if (outcome === undefined) return;
    if (outcome.failed) setFailure(errorMessage(outcome.code));
    else close();
  }

  if (!isOpen) {
    return (
      <Button
        variant={variant}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <form
      noValidate
      aria-label={label}
      onSubmit={(event) => void submit(event)}
      className="max-w-md space-y-4 border-border rounded-md border-2 p-4"
    >
      {failure ? <FormAlert>{failure}</FormAlert> : null}
      {children}
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          variant={variant === 'destructive' ? 'destructive' : 'primary'}
          disabled={isSubmitting}
        >
          {confirmLabel}
        </Button>
        <Button variant="outline" onClick={close}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}

/** A change that needs nothing but the proof, such as turning two-factor sign-in off. */
export function ProofOnlyAction({
  label,
  confirmLabel,
  isTwoFactorOn,
  variant,
  act,
  children,
}: {
  readonly label: string;
  readonly confirmLabel: string;
  readonly isTwoFactorOn: boolean;
  readonly variant?: ButtonVariant | undefined;
  readonly act: (proof: ReauthenticationProof) => Promise<ActionOutcome>;
  /** What the change means, shown above the proof. */
  readonly children?: ReactNode;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Reauthentication>({
    resolver: zodResolver(ReauthenticationSchema),
    defaultValues: proofDefaults(isTwoFactorOn),
  });
  return (
    <ProtectedAction
      label={label}
      confirmLabel={confirmLabel}
      variant={variant}
      isSubmitting={isSubmitting}
      onSubmit={(event) => submitted(handleSubmit, event, (values) => act(proofOf(values)))}
      onClose={() => {
        reset();
      }}
    >
      {children}
      <ReauthenticationFields
        password={register('password')}
        code={isTwoFactorOn ? register('secondFactor.code') : undefined}
        passwordError={errors.password !== undefined}
        codeError={errors.secondFactor !== undefined}
      />
    </ProtectedAction>
  );
}
