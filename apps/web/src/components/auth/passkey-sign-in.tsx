'use client';

import {
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { api } from '@/lib/api';
import { useAuthErrorMessage } from './use-auth-error-message';
import { useEnterApp } from './use-enter-app';
import { usePasskeySupport } from './use-passkey-support';

/** Signs in with a Passkey alone, where the browser can use one. */
export function PasskeySignIn() {
  const t = useTranslations('auth.passkey');
  const errorMessage = useAuthErrorMessage();
  const enterApp = useEnterApp();
  const isSupported = usePasskeySupport();
  const [isWorking, setIsWorking] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function signIn(): Promise<void> {
    setFailure(undefined);
    setIsWorking(true);
    try {
      const { data: options } = await api.POST('/v1/auth/passkey-sign-in/options');
      if (!options) throw new Error('No passkey options');
      // The options come from the API's WebAuthn library, in the form the browser expects.
      const answer = await startAuthentication({
        optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
      });
      const { error, response } = await api.POST('/v1/auth/passkey-sign-in', {
        body: {
          response: { ...answer, clientExtensionResults: { ...answer.clientExtensionResults } },
        },
      });
      if (!response.ok) {
        setFailure(errorMessage(error?.code));
        return;
      }
      enterApp();
    } catch {
      // The person closed the browser's prompt, or the passkey could not answer.
      setFailure(t('cancelled'));
    } finally {
      setIsWorking(false);
    }
  }

  if (!isSupported) return null;
  return (
    <>
      <p className="text-secondary text-faint-foreground text-center">{t('or')}</p>
      {failure ? <FormAlert>{failure}</FormAlert> : null}
      <Button
        variant="outline"
        className="w-full"
        disabled={isWorking}
        onClick={() => void signIn()}
      >
        {t('signIn')}
      </Button>
    </>
  );
}
