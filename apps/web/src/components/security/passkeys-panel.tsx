'use client';

import {
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import type { AccountSecurity, Passkey } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { usePasskeySupport } from '@/components/auth/use-passkey-support';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { outcomeOf, ProtectedAction, type ActionOutcome } from './protected-action';
import type { ReauthenticationProof } from './reauthentication-fields';
import { useRefreshSecurity } from './security-queries';

const MAX_PASSKEY_NAME_LENGTH = 80;

/** The Passkeys that sign the user in alone; adding or removing one asks for proof. */
export function PasskeysPanel({ security }: { readonly security: AccountSecurity }) {
  const t = useTranslations('security.passkeys');
  const headingId = useId();
  const refresh = useRefreshSecurity();
  const isSupported = usePasskeySupport();
  const [name, setName] = useState('');
  const isTwoFactorOn = security.twoFactor.isOn;

  async function add(proof: ReauthenticationProof): Promise<ActionOutcome> {
    const options = await api.POST('/v1/account/passkeys/options', { body: proof });
    if (!options.data) return outcomeOf(options.response, options.error);
    try {
      // The options come from the API's WebAuthn library, in the form the browser expects.
      const credential = await startRegistration({
        optionsJSON: options.data as unknown as PublicKeyCredentialCreationOptionsJSON,
      });
      const trimmed = name.trim();
      const { error, response } = await api.POST('/v1/account/passkeys', {
        body: { response: { ...credential }, ...(trimmed !== '' && { name: trimmed }) },
      });
      if (response.ok) {
        setName('');
        await refresh();
      }
      return outcomeOf(response, error);
    } catch {
      return { failed: true, code: 'PASSKEY_CANCELLED' };
    }
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-lg font-semibold">
        {t('heading')}
      </h3>
      {security.passkeys.length === 0 ? (
        <p>{t('none')}</p>
      ) : (
        <ul className="space-y-3">
          {security.passkeys.map((passkey) => (
            <PasskeyItem
              key={passkey.id}
              passkey={passkey}
              isTwoFactorOn={isTwoFactorOn}
              onRemoved={refresh}
            />
          ))}
        </ul>
      )}
      {isSupported ? (
        <ProtectedAction
          label={t('add')}
          confirmLabel={t('addConfirm')}
          isTwoFactorOn={isTwoFactorOn}
          act={add}
        >
          <FormField
            label={t('name')}
            hint={t('nameHint')}
            maxLength={MAX_PASSKEY_NAME_LENGTH}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </ProtectedAction>
      ) : (
        <p className="text-muted-foreground text-sm">{t('unsupported')}</p>
      )}
    </section>
  );
}

function PasskeyItem({
  passkey,
  isTwoFactorOn,
  onRemoved,
}: {
  readonly passkey: Passkey;
  readonly isTwoFactorOn: boolean;
  readonly onRemoved: () => Promise<void>;
}) {
  const t = useTranslations('security.passkeys');
  const format = useFormatter();
  const name = passkey.name ?? t('unnamed');
  return (
    <li className="space-y-2">
      <p>
        <span className="font-medium">{name}</span>{' '}
        <span className="text-muted-foreground text-sm">
          {t('addedAt', {
            date: format.dateTime(new Date(passkey.addedAt), { dateStyle: 'medium' }),
          })}
        </span>
      </p>
      <ProtectedAction
        label={t('remove', { name })}
        confirmLabel={t('removeConfirm')}
        isTwoFactorOn={isTwoFactorOn}
        act={async (proof) => {
          const { error, response } = await api.DELETE('/v1/account/passkeys/{passkeyId}', {
            params: { path: { passkeyId: passkey.id } },
            body: proof,
          });
          if (response.ok) await onRemoved();
          return outcomeOf(response, error);
        }}
      />
    </li>
  );
}
