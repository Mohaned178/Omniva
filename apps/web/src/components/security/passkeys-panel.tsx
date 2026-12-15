'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AddPasskeyRequestSchema,
  ReauthenticationSchema,
  type Passkey,
  type SecurityOverview,
} from '@omniva/schemas';
import {
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { usePasskeySupport } from '@/components/auth/use-passkey-support';
import { useWorkspaceWhen } from '@/components/overview/use-workspace-when';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import {
  outcomeOf,
  ProofOnlyAction,
  ProtectedAction,
  submitted,
  type ActionOutcome,
} from './protected-action';
import { proofDefaults, proofOf, ReauthenticationFields } from './reauthentication-fields';
import { useRefreshSecurity } from './security-queries';

/** The proof, with what the user calls the new Passkey. */
const NewPasskeySchema = ReauthenticationSchema.extend({
  name: AddPasskeyRequestSchema.shape.name,
});
type NewPasskey = z.infer<typeof NewPasskeySchema>;

/** The Passkeys that sign the user in alone; adding or removing one asks for proof. */
export function PasskeysPanel({ security }: { readonly security: SecurityOverview }) {
  const t = useTranslations('security.passkeys');
  const headingId = useId();
  const refresh = useRefreshSecurity();
  const isSupported = usePasskeySupport();
  const isTwoFactorOn = security.twoFactor.isOn;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-body font-extrabold">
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
        <AddPasskey isTwoFactorOn={isTwoFactorOn} onAdded={refresh} />
      ) : (
        <p className="text-muted-foreground text-secondary">{t('unsupported')}</p>
      )}
    </section>
  );
}

/** Asks for proof, then has the browser make a Passkey and keeps it. */
function AddPasskey({
  isTwoFactorOn,
  onAdded,
}: {
  readonly isTwoFactorOn: boolean;
  readonly onAdded: () => Promise<void>;
}) {
  const t = useTranslations('security.passkeys');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewPasskey>({
    resolver: zodResolver(NewPasskeySchema),
    defaultValues: proofDefaults(isTwoFactorOn),
  });

  async function add({ name, ...proof }: NewPasskey): Promise<ActionOutcome> {
    const options = await api.POST('/v1/security/passkeys/options', { body: proofOf(proof) });
    if (!options.data) return outcomeOf(options.response, options.error);
    try {
      // The options come from the API's WebAuthn library, in the form the browser expects.
      const credential = await startRegistration({
        optionsJSON: options.data as unknown as PublicKeyCredentialCreationOptionsJSON,
      });
      const { error, response } = await api.POST('/v1/security/passkeys', {
        body: { response: { ...credential }, ...(name !== undefined && { name }) },
      });
      if (response.ok) await onAdded();
      return outcomeOf(response, error);
    } catch {
      return { failed: true, code: 'PASSKEY_CANCELLED' };
    }
  }

  return (
    <ProtectedAction
      label={t('add')}
      confirmLabel={t('addConfirm')}
      isSubmitting={isSubmitting}
      onSubmit={(event) => submitted(handleSubmit, event, add)}
      onClose={() => {
        reset();
      }}
    >
      <FormField
        label={t('name')}
        hint={t('nameHint')}
        error={errors.name ? t('nameTooLong') : undefined}
        {...register('name', {
          // Left empty, the Passkey shows where it came from instead of a name.
          setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
        })}
      />
      <ReauthenticationFields
        password={register('password')}
        code={isTwoFactorOn ? register('secondFactor.code') : undefined}
        passwordError={errors.password !== undefined}
        codeError={errors.secondFactor !== undefined}
      />
    </ProtectedAction>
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
  const when = useWorkspaceWhen();
  const name = passkey.name ?? t('unnamed');
  return (
    <li className="space-y-2">
      <p>
        <span className="font-medium">{name}</span>{' '}
        <span className="text-muted-foreground text-secondary">
          {t('addedAt', {
            date: when.day(passkey.addedAt),
          })}
        </span>
      </p>
      <ProofOnlyAction
        label={t('remove', { name })}
        confirmLabel={t('removeConfirm')}
        isTwoFactorOn={isTwoFactorOn}
        act={async (proof) => {
          const { error, response } = await api.DELETE('/v1/security/passkeys/{passkeyId}', {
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
