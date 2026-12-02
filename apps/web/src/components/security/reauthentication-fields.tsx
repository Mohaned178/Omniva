'use client';

import type { SecondFactorProof } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { FormField } from '@/components/ui/form-field';

/** What the user typed to prove it is them, kept by the form that needs it. */
export interface ReauthenticationInput {
  readonly password: string;
  readonly code: string;
}

/** Re-authentication as the API takes it, with the code only when there is one. */
export interface ReauthenticationProof {
  readonly password: string;
  readonly secondFactor?: SecondFactorProof;
}

export const EMPTY_REAUTHENTICATION: ReauthenticationInput = { password: '', code: '' };

/** The proof as the API takes it: the code only when two-factor sign-in is on. */
export function reauthenticationOf(
  input: ReauthenticationInput,
  isTwoFactorOn: boolean,
): ReauthenticationProof {
  const code = input.code.trim();
  return {
    password: input.password,
    ...(isTwoFactorOn && code !== '' && { secondFactor: { method: 'authenticator', code } }),
  };
}

/** Whether enough has been typed to try. */
export function isReauthenticationComplete(
  input: ReauthenticationInput,
  isTwoFactorOn: boolean,
): boolean {
  return input.password !== '' && (!isTwoFactorOn || input.code.trim() !== '');
}

/**
 * Re-authentication (GLOSSARY.md): the password again, and the authenticator app's code when
 * two-factor sign-in is on, asked for with each sensitive change.
 */
export function ReauthenticationFields({
  isTwoFactorOn,
  value,
  onChange,
}: {
  readonly isTwoFactorOn: boolean;
  readonly value: ReauthenticationInput;
  readonly onChange: (value: ReauthenticationInput) => void;
}) {
  const t = useTranslations('security.reauthentication');
  return (
    <fieldset className="space-y-4">
      <legend className="text-muted-foreground mb-2 text-sm">{t('legend')}</legend>
      <FormField
        label={t('password')}
        type="password"
        autoComplete="current-password"
        value={value.password}
        onChange={(event) => {
          onChange({ ...value, password: event.target.value });
        }}
      />
      {isTwoFactorOn ? (
        <FormField
          label={t('code')}
          autoComplete="one-time-code"
          inputMode="numeric"
          value={value.code}
          onChange={(event) => {
            onChange({ ...value, code: event.target.value });
          }}
        />
      ) : null}
    </fieldset>
  );
}
