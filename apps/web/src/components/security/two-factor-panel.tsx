'use client';

import type { AccountSecurity, TwoFactorSetup } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useId, useState } from 'react';
import { useAuthErrorMessage } from '@/components/auth/use-auth-error-message';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { outcomeOf, ProtectedAction } from './protected-action';
import { RecoveryCodeList } from './recovery-code-list';
import { useRefreshSecurity } from './security-queries';

/** Two-factor sign-in: an authenticator app's code after the password, with Recovery codes. */
export function TwoFactorPanel({ security }: { readonly security: AccountSecurity }) {
  const t = useTranslations('security.twoFactor');
  const headingId = useId();
  const refresh = useRefreshSecurity();
  const [setup, setSetup] = useState<TwoFactorSetup>();
  const [renewedCodes, setRenewedCodes] = useState<readonly string[]>();
  const { isOn, recoveryCodesLeft } = security.twoFactor;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-lg font-semibold">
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
            <ProtectedAction
              label={t('renewCodes')}
              confirmLabel={t('renewCodesConfirm')}
              isTwoFactorOn
              act={async (proof) => {
                const { data, error, response } = await api.POST(
                  '/v1/account/two-factor/recovery-codes',
                  { body: proof },
                );
                if (data) {
                  setRenewedCodes(data.recoveryCodes);
                  await refresh();
                }
                return outcomeOf(response, error);
              }}
            />
            <ProtectedAction
              label={t('turnOff')}
              confirmLabel={t('turnOffConfirm')}
              isTwoFactorOn
              act={async (proof) => {
                const { error, response } = await api.POST('/v1/account/two-factor/turn-off', {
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
          <ProtectedAction
            label={t('turnOn')}
            confirmLabel={t('continue')}
            isTwoFactorOn={false}
            variant="primary"
            act={async (proof) => {
              const { data, error, response } = await api.POST('/v1/account/two-factor/setup', {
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
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);

  async function confirm(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    setFailure(undefined);
    setIsWorking(true);
    const { error, response } = await api.POST('/v1/account/two-factor/confirmation', {
      body: { code },
    });
    setIsWorking(false);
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
        <a href={setup.setupUri} className="underline">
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
      <form noValidate onSubmit={(event) => void confirm(event)} className="max-w-md space-y-4">
        {failure ? <FormAlert>{failure}</FormAlert> : null}
        <FormField
          label={t('codeFromApp')}
          autoComplete="one-time-code"
          inputMode="numeric"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
        <Button type="submit" disabled={isWorking || code.trim() === ''}>
          {t('confirm')}
        </Button>
      </form>
    </div>
  );
}
