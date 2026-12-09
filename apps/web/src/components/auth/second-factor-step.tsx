'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SecondFactorProofSchema, type SecondFactorProof } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { LinkButton } from '@/components/ui/link-button';
import { api } from '@/lib/api';
import { AuthField } from './auth-field';
import { AuthCard, AuthHeading, AuthShell } from './auth-shell';
import { AUTH_LINK_CLASS_NAME, AUTH_TITLE_CLASS_NAME } from './auth-styles';
import { CodeInput } from './code-input';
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
  const code = useWatch({ control, name: 'code' });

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
      <AuthShell>
        <AuthCard>
          <AuthHeading
            eyebrow={t('eyebrow')}
            title={
              <FocusedHeading className={AUTH_TITLE_CLASS_NAME}>
                {t('resetRequested.heading')}
              </FocusedHeading>
            }
            intro={t('resetRequested.body')}
          />
        </AuthCard>
      </AuthShell>
    );
  }

  const codeError = errors.code ? t('codeRequired') : undefined;
  return (
    <AuthShell>
      <AuthCard>
        <AuthHeading
          eyebrow={t('eyebrow')}
          title={<FocusedHeading className={AUTH_TITLE_CLASS_NAME}>{t('heading')}</FocusedHeading>}
          intro={isRecoveryCode ? t('recoveryCodeIntro') : t('authenticatorIntro')}
        />
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(submit)(event)}
          className="flex flex-col gap-[18px]"
        >
          {failure ? <FormAlert>{failure}</FormAlert> : null}
          {isRecoveryCode ? (
            <AuthField
              label={t('recoveryCode')}
              autoComplete="one-time-code"
              error={codeError}
              {...register('code')}
            />
          ) : (
            <CodeInput
              label={t('authenticatorCode')}
              value={code}
              error={codeError}
              {...register('code')}
            />
          )}
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? t('submitting') : t('submit')}
          </Button>
        </form>
        <LinkButton
          size="inline"
          className={`${AUTH_LINK_CLASS_NAME} w-fit`}
          onClick={() => {
            reset({ method: isRecoveryCode ? 'authenticator' : 'recovery-code', code: '' });
          }}
        >
          {isRecoveryCode ? t('useAuthenticator') : t('useRecoveryCode')}
        </LinkButton>
        <div className="flex flex-col items-start gap-1 pt-2">
          <p className="text-secondary text-muted-foreground">{t('lostBoth')}</p>
          <LinkButton
            size="inline"
            className={AUTH_LINK_CLASS_NAME}
            onClick={() => void requestReset()}
          >
            {t('requestReset')}
          </LinkButton>
        </div>
      </AuthCard>
    </AuthShell>
  );
}
