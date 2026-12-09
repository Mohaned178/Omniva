'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  SignUpRequestSchema,
  type SignUpRequest,
} from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { api } from '@/lib/api';
import { SIGN_IN_PATH } from '@/lib/routes';
import { AuthField } from './auth-field';
import { AuthCard, AuthHeading, AuthShell, AuthTitle } from './auth-shell';
import { AUTH_LINK_CLASS_NAME } from './auth-styles';
import { CheckYourEmail } from './check-your-email';
import { useAuthErrorMessage } from './use-auth-error-message';

export function SignUpForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const [sentTo, setSentTo] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpRequest>({ resolver: zodResolver(SignUpRequestSchema) });

  async function signUp(values: SignUpRequest): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/sign-up', { body: values });
    if (response.ok) setSentTo(values.email);
    else setFailure(errorMessage(error?.code));
  }

  if (sentTo !== undefined) return <CheckYourEmail email={sentTo} />;

  function passwordError(): string | undefined {
    const type = errors.password?.type;
    if (type === undefined) return undefined;
    if (type === 'too_small') return t('errors.passwordTooShort', { min: MIN_PASSWORD_LENGTH });
    if (type === 'too_big') return t('errors.passwordTooLong', { max: MAX_PASSWORD_LENGTH });
    return t('errors.passwordRequired');
  }

  return (
    <AuthShell promise="slips">
      <AuthCard isForm>
        <AuthHeading
          isTight
          eyebrow={t('signUp.eyebrow')}
          title={<AuthTitle>{t('signUp.heading')}</AuthTitle>}
          intro={t('signUp.intro')}
        />
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(signUp)(event)}
          className="flex flex-col gap-5"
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
          <AuthField
            label={t('password')}
            type="password"
            autoComplete="new-password"
            placeholder={t('signUp.passwordPlaceholder', { min: MIN_PASSWORD_LENGTH })}
            hint={t('signUp.passwordHint', { min: MIN_PASSWORD_LENGTH })}
            error={passwordError()}
            {...register('password')}
          />
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? t('signUp.submitting') : t('signUp.submit')}
          </Button>
        </form>
        <p className="text-body text-muted-foreground flex items-baseline gap-1.5">
          {t('signUp.alreadySignedUp')}
          <Link href={SIGN_IN_PATH} className={AUTH_LINK_CLASS_NAME}>
            {t('signUp.signInLink')}
          </Link>
        </p>
      </AuthCard>
    </AuthShell>
  );
}
