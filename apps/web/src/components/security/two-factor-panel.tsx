'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  TwoFactorConfirmationSchema,
  type SecurityOverview,
  type TwoFactorConfirmation as Confirmation,
  type TwoFactorSetup,
} from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuthErrorMessage } from '@/components/auth/use-auth-error-message';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { outcomeOf, ProofOnlyAction } from './protected-action';
import { RecoveryCodeList } from './recovery-code-list';
import { useRefreshSecurity } from './security-queries';

/** Two-factor sign-in: an authenticator app's code after the password, with Recovery codes. */
export function TwoFactorPanel({ security }: { readonly security: SecurityOverview }) {
  const t = useTranslations('security.twoFactor');
  const headingId = useId();
  const refresh = useRefreshSecurity();
  const [setup, setSetup] = useState<TwoFactorSetup>();
  const [renewedCodes, setRenewedCodes] = useState<readonly string[]>();
  const { isOn, recoveryCodesLeft } = security.twoFactor;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-body font-extrabold">
        {t('heading')}
      </h3>
      {setup ? (
        <TwoFactorConfirmation
          setup={setup}
          onDone={async () => {
            setSetup(undefined);
            await refresh();
          }}
        />
      ) : isOn ? (
        <>
          <p>{t('on', { count: recoveryCodesLeft })}</p>
          {renewedCodes ? <RecoveryCodeList codes={renewedCodes} /> : null}
          <div className="flex flex-wrap items-start gap-3">
            <ProofOnlyAction
              label={t('renewCodes')}
              confirmLabel={t('renewCodesConfirm')}
              isTwoFactorOn
              act={async (proof) => {
                const { data, error, response } = await api.POST(
                  '/v1/security/two-factor/recovery-codes',
                  { body: proof },
                );
                if (data) {
                  setRenewedCodes(data.recoveryCodes);
                  await refresh();
                }
                return outcomeOf(response, error);
              }}
            />
            <ProofOnlyAction
              label={t('turnOff')}
              confirmLabel={t('turnOffConfirm')}
              isTwoFactorOn
              act={async (proof) => {
                const { error, response } = await api.POST('/v1/security/two-factor/turn-off', {
                  body: proof,
                });
                if (response.ok) {
                  setRenewedCodes(undefined);
                  await refresh();
                }
                return outcomeOf(response, error);
              }}
            />
          </div>
        </>
      ) : (
        <>
          <p>{t('off')}</p>
          <ProofOnlyAction
            label={t('turnOn')}
            confirmLabel={t('continue')}
            isTwoFactorOn={false}
            variant="primary"
            act={async (proof) => {
              const { data, error, response } = await api.POST('/v1/security/two-factor/setup', {
                body: proof,
              });
              if (data) setSetup(data);
              return outcomeOf(response, error);
            }}
          />
        </>
      )}
    </section>
  );
}

/** The app is set up with the key; a code from it proves so and turns two-factor sign-in on. */
function TwoFactorConfirmation({
  setup,
  onDone,
}: {
  readonly setup: TwoFactorSetup;
  readonly onDone: () => Promise<void>;
}) {
  const t = useTranslations('security.twoFactor');
  const errorMessage = useAuthErrorMessage();
  const [failure, setFailure] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Confirmation>({ resolver: zodResolver(TwoFactorConfirmationSchema) });

  async function confirm(values: Confirmation): Promise<void> {
    setFailure(undefined);
    const { error, response } = await api.POST('/v1/security/two-factor/confirmation', {
      body: values,
    });
    if (!response.ok) {
      setFailure(errorMessage(error?.code));
      return;
    }
    await onDone();
  }

  return (
    <div className="space-y-4">
      <p>{t('setupIntro')}</p>
      <p>
        <a href={setup.setupUri} className="text-primary-text underline underline-offset-2">
          {t('openInApp')}
        </a>
      </p>
      <p>
        {t('orTypeKey')}{' '}
        <code data-testid="two-factor-key" className="font-mono break-all">
          {setup.secret}
        </code>
      </p>
      <RecoveryCodeList codes={setup.recoveryCodes} />
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(confirm)(event)}
        className="max-w-md space-y-4"
      >
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={t('codeFromApp')}
          autoComplete="one-time-code"
          inputMode="numeric"
          error={errors.code ? t('codeRequired') : undefined}
          {...register('code')}
        />
        <Button type="submit" disabled={isSubmitting}>
          {t('confirm')}
        </Button>
      </form>
    </div>
  );
}
