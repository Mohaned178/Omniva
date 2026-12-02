'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, type ReactNode, useState } from 'react';
import { useAuthErrorMessage } from '@/components/auth/use-auth-error-message';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import {
  EMPTY_REAUTHENTICATION,
  isReauthenticationComplete,
  ReauthenticationFields,
  reauthenticationOf,
  type ReauthenticationProof,
} from './reauthentication-fields';

/** What a sensitive change answered: nothing when it worked, else the API's error code. */
export type ActionOutcome =
  { readonly failed: false } | { readonly failed: true; readonly code?: string | undefined };

/**
 * A sensitive change behind Re-authentication: a button opens a short form with any fields
 * the change needs and the proof that it is the user, then makes the change.
 */
export function ProtectedAction({
  label,
  confirmLabel,
  isTwoFactorOn,
  isReady = true,
  variant = 'outline',
  children,
  act,
}: {
  readonly label: string;
  readonly confirmLabel: string;
  readonly isTwoFactorOn: boolean;
  /** Whether the change's own fields are filled in enough to try. */
  readonly isReady?: boolean;
  readonly variant?: 'primary' | 'outline';
  /** The change's own fields, shown above the proof. */
  readonly children?: ReactNode;
  readonly act: (proof: ReauthenticationProof) => Promise<ActionOutcome>;
}) {
  const t = useTranslations('security');
  const errorMessage = useAuthErrorMessage();
  const [isOpen, setIsOpen] = useState(false);
  const [proof, setProof] = useState(EMPTY_REAUTHENTICATION);
  const [failure, setFailure] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);

  function close(): void {
    setIsOpen(false);
    setProof(EMPTY_REAUTHENTICATION);
    setFailure(undefined);
  }

  async function submit(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    setFailure(undefined);
    setIsWorking(true);
    const outcome = await act(reauthenticationOf(proof, isTwoFactorOn));
    setIsWorking(false);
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
  const canSubmit = isReady && isReauthenticationComplete(proof, isTwoFactorOn) && !isWorking;
  return (
    <form
      noValidate
      aria-label={label}
      onSubmit={(event) => void submit(event)}
      className="max-w-md space-y-4 rounded-md border p-4"
    >
      {failure ? <FormAlert>{failure}</FormAlert> : null}
      {children}
      <ReauthenticationFields isTwoFactorOn={isTwoFactorOn} value={proof} onChange={setProof} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!canSubmit}>
          {confirmLabel}
        </Button>
        <Button variant="outline" onClick={close}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}

/** The outcome of a call through the API client. */
export function outcomeOf(
  response: Response,
  error: { readonly code?: string } | undefined,
): ActionOutcome {
  return response.ok ? { failed: false } : { failed: true, code: error?.code };
}
