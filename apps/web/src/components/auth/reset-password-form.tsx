'use client';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { FORGOT_PASSWORD_PATH, SIGN_IN_PATH } from '@/lib/routes';
import { useAuthErrorMessage } from './use-auth-error-message';

/**
 * Chooses a new password with the token from the emailed link. It is a POST from the page, so
 * mail scanners that follow links change nothing. Every Device is signed out afterwards.
 */
export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [failure, setFailure] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const isTooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;

  async function submit(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    setFailure(undefined);
    setIsSubmitting(true);
    const { error, response } = await api.POST('/v1/auth/password-reset', {
      body: { token, password },
    });
    setIsSubmitting(false);
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    setIsDone(true);
  }

  if (isDone) {
    return (
      <section>
        <FocusedHeading>{t('resetPassword.doneHeading')}</FocusedHeading>
        <p className="text-muted-foreground mt-3">{t('resetPassword.doneBody')}</p>
        <Link href={SIGN_IN_PATH} className="mt-6 inline-block underline">
          {t('resetPassword.signInLink')}
        </Link>
      </section>
    );
  }
  return (
    <section>
      <h1 className="text-3xl font-semibold">{t('resetPassword.heading')}</h1>
      <form noValidate onSubmit={(event) => void submit(event)} className="mt-8 space-y-5">
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={t('resetPassword.newPassword')}
          type="password"
          autoComplete="new-password"
          maxLength={MAX_PASSWORD_LENGTH}
          hint={t('signUp.passwordHint', { min: MIN_PASSWORD_LENGTH })}
          error={
            isTooShort ? t('errors.passwordTooShort', { min: MIN_PASSWORD_LENGTH }) : undefined
          }
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        <Button
          type="submit"
          disabled={isSubmitting || password.length < MIN_PASSWORD_LENGTH}
          className="w-full"
        >
          {t('resetPassword.submit')}
        </Button>
      </form>
      <p className="mt-6 text-sm">
        <Link href={FORGOT_PASSWORD_PATH} className="underline">
          {t('resetPassword.newLink')}
        </Link>
      </p>
    </section>
  );
}
