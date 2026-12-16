'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PasswordResetRequestSchema, type PasswordResetRequest } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { SpamFolderNote } from '@/components/ui/spam-folder-note';
import { api } from '@/lib/api';
import { SIGN_IN_PATH } from '@/lib/routes';
import { AuthField } from './auth-field';
import { AuthCard, AuthHeading, AuthShell, AuthTitle } from './auth-shell';
import { AUTH_LINK_CLASS_NAME } from './auth-styles';
import { useAuthErrorMessage } from './use-auth-error-message';

/** Asks for a password-reset link; the answer is the same whether or not the address is known. */
export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const [failure, setFailure] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetRequest>({ resolver: zodResolver(PasswordResetRequestSchema) });

  // The answer appears below the form; moving focus to it tells a screen-reader user it came.
  useEffect(() => {
    sentHeading.current?.focus();
  }, [sentTo]);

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

  return (
    <AuthShell>
      <AuthCard>
        <AuthHeading
          eyebrow={t('forgotPassword.eyebrow')}
          title={<AuthTitle>{t('forgotPassword.heading')}</AuthTitle>}
          intro={t('forgotPassword.intro')}
        />
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(requestLink)(event)}
          className="flex flex-col gap-[18px]"
        >
          {failure ? <FormAlert>{failure}</FormAlert> : null}
          <AuthField
            label={t('email')}
            type="email"
            autoComplete="email"
            placeholder={t('emailPlaceholder')}
            error={errors.email ? t('errors.emailInvalid') : undefined}
            {...register('email')}
          />
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {t('forgotPassword.submit')}
          </Button>
        </form>
        <Link href={SIGN_IN_PATH} className={`${AUTH_LINK_CLASS_NAME} w-fit`}>
          {t('forgotPassword.backToSignIn')}
        </Link>
        {sentTo !== undefined ? (
          <div className="bg-success-tint flex flex-col gap-1 rounded-[14px] p-3.5">
            <h2
              ref={sentHeading}
              tabIndex={-1}
              className="text-label text-success font-sans tracking-normal outline-none"
            >
              {t('forgotPassword.sentHeading')}
            </h2>
            <p className="text-secondary text-muted-foreground">
              {t('forgotPassword.sentBody', { email: sentTo })}
            </p>
            <SpamFolderNote />
          </div>
        ) : null}
      </AuthCard>
    </AuthShell>
  );
}
