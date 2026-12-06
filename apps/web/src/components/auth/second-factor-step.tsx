'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SecondFactorProofSchema, type SecondFactorProof } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { useAuthErrorMessage } from './use-auth-error-message';
import { useEnterApp } from './use-enter-app';

/**
 * The second step of signing in with two-factor sign-in on: the authenticator app's code, or
 * a Recovery code. Someone who has lost both can ask for a Second-factor reset from here.
 */
export function SecondFactorStep() {
  const t = useTranslations('auth.secondFactor');
  const errorMessage = useAuthErrorMessage();
  const enterApp = useEnterApp();
  const [failure, setFailure] = useState<string>();
  const [isResetRequested, setIsResetRequested] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SecondFactorProof>({
    resolver: zodResolver(SecondFactorProofSchema),
    defaultValues: { method: 'authenticator', code: '' },
  });
  const isRecoveryCode = useWatch({ control, name: 'method' }) === 'recovery-code';

  async function submit(proof: SecondFactorProof): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/sign-in/second-factor', {
      body: proof,
    });
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    enterApp();
  }

  async function requestReset(): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/auth/second-factor-reset-request');
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    setIsResetRequested(true);
  }

  if (isResetRequested) {
    return (
      <section>
        <FocusedHeading>{t('resetRequested.heading')}</FocusedHeading>
        <p className="text-muted-foreground mt-3">{t('resetRequested.body')}</p>
      </section>
    );
  }

  return (
    <section>
      <FocusedHeading>{t('heading')}</FocusedHeading>
      <p className="text-muted-foreground mt-3">
        {isRecoveryCode ? t('recoveryCodeIntro') : t('authenticatorIntro')}
      </p>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="mt-8 space-y-5"
      >
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={isRecoveryCode ? t('recoveryCode') : t('authenticatorCode')}
          autoComplete="one-time-code"
          inputMode={isRecoveryCode ? 'text' : 'numeric'}
          error={errors.code ? t('codeRequired') : undefined}
          {...register('code')}
        />
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? t('submitting') : t('submit')}
        </Button>
      </form>
      <div className="mt-6 space-y-3 text-sm">
        <button
          type="button"
          className="underline"
          onClick={() => {
            reset({ method: isRecoveryCode ? 'authenticator' : 'recovery-code', code: '' });
          }}
        >
          {isRecoveryCode ? t('useAuthenticator') : t('useRecoveryCode')}
        </button>
        <p>
          {t('lostBoth')}{' '}
          <button type="button" className="underline" onClick={() => void requestReset()}>
            {t('requestReset')}
          </button>
        </p>
      </div>
    </section>
  );
}
