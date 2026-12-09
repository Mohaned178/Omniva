'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SignInRequestSchema, type SignInRequest } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { api } from '@/lib/api';
import { FORGOT_PASSWORD_PATH, SIGN_UP_PATH } from '@/lib/routes';
import { AuthField } from './auth-field';
import { AuthCard, AuthHeading, AuthShell, AuthTitle } from './auth-shell';
import { AUTH_LINK_CLASS_NAME } from './auth-styles';
import { PasskeySignIn } from './passkey-sign-in';
import { SecondFactorStep } from './second-factor-step';
import { useAuthErrorMessage } from './use-auth-error-message';
import { useEnterApp } from './use-enter-app';
import { useSignInRequired } from './sign-in-notice';

/** The API's answer when the password is right and the Second factor is still to come. */
const SECOND_FACTOR_REQUIRED = 202;

/**
 * Signing in: the password, then the Second factor when two-factor sign-in is on. A Passkey
 * signs in on its own instead.
 */
export function SignInForm() {
  const t = useTranslations('auth');
  const errorMessage = useAuthErrorMessage();
  const enterApp = useEnterApp();
  const isSignInRequired = useSignInRequired();
  const [failure, setFailure] = useState<string>();
  const [isSecondFactorDue, setIsSecondFactorDue] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInRequest>({ resolver: zodResolver(SignInRequestSchema) });

  async function signIn(values: SignInRequest): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/sign-in', { body: values });
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    if (response.status === SECOND_FACTOR_REQUIRED) {
      setIsSecondFactorDue(true);
      return;
    }
    enterApp();
  }

  if (isSecondFactorDue) return <SecondFactorStep />;

  return (
    <AuthShell>
      <AuthCard isForm>
        <AuthHeading
          isTight
          eyebrow={t('signIn.eyebrow')}
          title={<AuthTitle>{t('signIn.heading')}</AuthTitle>}
          intro={isSignInRequired ? t('signIn.continueIntro') : t('signIn.intro')}
        />
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(signIn)(event)}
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
            autoComplete="current-password"
            placeholder={t('signIn.passwordPlaceholder')}
            error={errors.password ? t('errors.passwordRequired') : undefined}
            {...register('password')}
          />
          <Link href={FORGOT_PASSWORD_PATH} className={`${AUTH_LINK_CLASS_NAME} w-fit`}>
            {t('signIn.forgotPassword')}
          </Link>
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? t('signIn.submitting') : t('signIn.submit')}
          </Button>
        </form>
        <PasskeySignIn />
        <p className="text-body text-muted-foreground flex items-baseline gap-1.5">
          {t('signIn.newHere')}
          <Link href={SIGN_UP_PATH} className={AUTH_LINK_CLASS_NAME}>
            {t('signIn.signUpLink')}
          </Link>
        </p>
      </AuthCard>
    </AuthShell>
  );
}
