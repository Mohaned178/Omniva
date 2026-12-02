'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PasswordResetRequestSchema, type PasswordResetRequest } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { SIGN_IN_PATH } from '@/lib/routes';
import { useAuthErrorMessage } from './use-auth-error-message';

/** Asks for a password-reset link; the answer is the same whether or not the address is known. */
export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const [failure, setFailure] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetRequest>({ resolver: zodResolver(PasswordResetRequestSchema) });

  async function requestLink(values: PasswordResetRequest): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/password-reset-request', {
      body: values,
    });
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    setSentTo(values.email);
  }

  if (sentTo !== undefined) {
    return (
      <section>
        <FocusedHeading>{t('forgotPassword.sentHeading')}</FocusedHeading>
        <p className="text-muted-foreground mt-3">
          {t('forgotPassword.sentBody', { email: sentTo })}
        </p>
      </section>
    );
  }
  return (
    <section>
      <h1 className="text-3xl font-semibold">{t('forgotPassword.heading')}</h1>
      <p className="text-muted-foreground mt-3">{t('forgotPassword.intro')}</p>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(requestLink)(event)}
        className="mt-8 space-y-5"
      >
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={t('email')}
          type="email"
          autoComplete="email"
          error={errors.email ? t('errors.emailInvalid') : undefined}
          {...register('email')}
        />
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {t('forgotPassword.submit')}
        </Button>
      </form>
      <p className="mt-6 text-sm">
        <Link href={SIGN_IN_PATH} className="underline">
          {t('forgotPassword.backToSignIn')}
        </Link>
      </p>
    </section>
  );
}
