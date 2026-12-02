'use client';

import type { SecondFactorProof } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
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
  const [method, setMethod] = useState<SecondFactorProof['method']>('authenticator');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetRequested, setIsResetRequested] = useState(false);

  async function submit(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    setFailure(undefined);
    setIsSubmitting(true);
    const { error, response } = await api.POST('/v1/auth/sign-in/second-factor', {
      body: { method, code },
    });
    setIsSubmitting(false);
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

  const isRecoveryCode = method === 'recovery-code';
  return (
    <section>
      <FocusedHeading>{t('heading')}</FocusedHeading>
      <p className="text-muted-foreground mt-3">
        {isRecoveryCode ? t('recoveryCodeIntro') : t('authenticatorIntro')}
      </p>
      <form noValidate onSubmit={(event) => void submit(event)} className="mt-8 space-y-5">
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          key={method}
          label={isRecoveryCode ? t('recoveryCode') : t('authenticatorCode')}
          autoComplete="one-time-code"
          inputMode={isRecoveryCode ? 'text' : 'numeric'}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
        <Button type="submit" disabled={isSubmitting || code.trim() === ''} className="w-full">
          {isSubmitting ? t('submitting') : t('submit')}
        </Button>
      </form>
      <div className="mt-6 space-y-3 text-sm">
        <button
          type="button"
          className="underline"
          onClick={() => {
            setMethod(isRecoveryCode ? 'authenticator' : 'recovery-code');
            setCode('');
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
