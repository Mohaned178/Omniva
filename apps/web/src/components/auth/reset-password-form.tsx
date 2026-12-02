'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, PasswordResetSchema } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { FORGOT_PASSWORD_PATH, SIGN_IN_PATH } from '@/lib/routes';
import { useAuthErrorMessage } from './use-auth-error-message';

/** The new password; the token comes from the link, not the form. */
const NewPasswordSchema = PasswordResetSchema.pick({ password: true });
type NewPassword = z.infer<typeof NewPasswordSchema>;

/**
 * Chooses a new password with the token from the emailed link. It is a POST from the page, so
 * mail scanners that follow links change nothing.
 */
export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const token = useSearchParams().get('token') ?? '';
  const [failure, setFailure] = useState<string>();
  const [isDone, setIsDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPassword>({ resolver: zodResolver(NewPasswordSchema) });

  async function submit({ password }: NewPassword): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/password-reset', {
      body: { token, password },
    });
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    setIsDone(true);
  }

  function passwordError(): string | undefined {
    const type = errors.password?.type;
    if (type === undefined) return undefined;
    if (type === 'too_big') return t('errors.passwordTooLong', { max: MAX_PASSWORD_LENGTH });
    return t('errors.passwordTooShort', { min: MIN_PASSWORD_LENGTH });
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
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="mt-8 space-y-5"
      >
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={t('resetPassword.newPassword')}
          type="password"
          autoComplete="new-password"
          maxLength={MAX_PASSWORD_LENGTH}
          hint={t('signUp.passwordHint', { min: MIN_PASSWORD_LENGTH })}
          error={passwordError()}
          {...register('password')}
        />
        <Button type="submit" disabled={isSubmitting} className="w-full">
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
