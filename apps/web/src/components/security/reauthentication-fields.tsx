'use client';

import type { Reauthentication, SecondFactorProof } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { FormField } from '@/components/ui/form-field';

/** Re-authentication as the API takes it, with the Second factor only when there is one. */
export interface ReauthenticationProof {
  readonly password: string;
  readonly secondFactor?: SecondFactorProof;
}

/** An empty proof: the password, and the app's code too when two-factor sign-in is on. */
export function proofDefaults(isTwoFactorOn: boolean): Reauthentication {
  return {
    password: '',
    ...(isTwoFactorOn && { secondFactor: { method: 'authenticator', code: '' } }),
  };
}

/** The proof a form holds, without the fields it left out. */
export function proofOf({ password, secondFactor }: Reauthentication): ReauthenticationProof {
  return { password, ...(secondFactor !== undefined && { secondFactor }) };
}

/**
 * Re-authentication (GLOSSARY.md): the password again, and the authenticator app's code when
 * two-factor sign-in is on, asked for with each sensitive change.
 */
export function ReauthenticationFields({
  password,
  code,
  passwordError,
  codeError,
}: {
  readonly password: UseFormRegisterReturn;
  /** Only when two-factor sign-in is on. */
  readonly code?: UseFormRegisterReturn | undefined;
  readonly passwordError: boolean;
  readonly codeError: boolean;
}) {
  const t = useTranslations('security.reauthentication');
  return (
    <fieldset className="space-y-4">
      <legend className="text-muted-foreground text-secondary mb-2">{t('legend')}</legend>
      <FormField
        label={t('password')}
        type="password"
        autoComplete="current-password"
        error={passwordError ? t('passwordRequired') : undefined}
        {...password}
      />
      {code ? (
        <FormField
          label={t('code')}
          autoComplete="one-time-code"
          inputMode="numeric"
          error={codeError ? t('codeRequired') : undefined}
          {...code}
        />
      ) : null}
    </fieldset>
  );
}
