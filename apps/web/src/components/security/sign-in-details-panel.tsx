'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ChangeEmailRequestSchema,
  ChangePasswordRequestSchema,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
} from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { outcomeOf, ProtectedAction, submitted } from './protected-action';
import { proofDefaults, proofOf, ReauthenticationFields } from './reauthentication-fields';
import { useRefreshSecurity } from './security-queries';

/** The password and email address the user signs in with. */
export function SignInDetailsPanel({ isTwoFactorOn }: { readonly isTwoFactorOn: boolean }) {
  const t = useTranslations('security.signInDetails');
  const headingId = useId();
  const [notice, setNotice] = useState<string>();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-body font-extrabold">
        {t('heading')}
      </h3>
      <div className="flex flex-wrap items-start gap-3">
        <ChangePassword isTwoFactorOn={isTwoFactorOn} onChanged={setNotice} />
        <ChangeEmail isTwoFactorOn={isTwoFactorOn} onChanged={setNotice} />
      </div>
      <p role="status" className="text-secondary">
        {notice ?? ''}
      </p>
    </section>
  );
}

interface ChangeProps {
  readonly isTwoFactorOn: boolean;
  /** Tells the user what happened. */
  readonly onChanged: (notice: string) => void;
}

function ChangePassword({ isTwoFactorOn, onChanged }: ChangeProps) {
  const t = useTranslations('security.signInDetails');
  const auth = useTranslations('auth.errors');
  const refresh = useRefreshSecurity();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordRequest>({
    resolver: zodResolver(ChangePasswordRequestSchema),
    defaultValues: { ...proofDefaults(isTwoFactorOn), newPassword: '' },
  });

  return (
    <ProtectedAction
      label={t('changePassword')}
      confirmLabel={t('changePasswordConfirm')}
      isSubmitting={isSubmitting}
      onSubmit={(event) =>
        submitted(handleSubmit, event, async ({ newPassword, ...proof }) => {
          const { error, response } = await api.POST('/v1/security/password', {
            body: { ...proofOf(proof), newPassword },
          });
          if (response.ok) {
            onChanged(t('passwordChanged'));
            await refresh();
          }
          return outcomeOf(response, error);
        })
      }
      onClose={() => {
        reset();
      }}
    >
      <FormField
        label={t('newPassword')}
        type="password"
        autoComplete="new-password"
        maxLength={MAX_PASSWORD_LENGTH}
        hint={t('newPasswordHint', { min: MIN_PASSWORD_LENGTH })}
        error={
          errors.newPassword ? auth('passwordTooShort', { min: MIN_PASSWORD_LENGTH }) : undefined
        }
        {...register('newPassword')}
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

function ChangeEmail({ isTwoFactorOn, onChanged }: ChangeProps) {
  const t = useTranslations('security.signInDetails');
  const auth = useTranslations('auth.errors');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangeEmailRequest>({
    resolver: zodResolver(ChangeEmailRequestSchema),
    defaultValues: { ...proofDefaults(isTwoFactorOn), newEmail: '' },
  });

  return (
    <ProtectedAction
      label={t('changeEmail')}
      confirmLabel={t('changeEmailConfirm')}
      isSubmitting={isSubmitting}
      onSubmit={(event) =>
        submitted(handleSubmit, event, async ({ newEmail, ...proof }) => {
          const { error, response } = await api.POST('/v1/security/email', {
            body: { ...proofOf(proof), newEmail },
          });
          if (response.ok) onChanged(t('emailLinkSent', { address: newEmail }));
          return outcomeOf(response, error);
        })
      }
      onClose={() => {
        reset();
      }}
    >
      <FormField
        label={t('newEmail')}
        type="email"
        autoComplete="email"
        error={errors.newEmail ? auth('emailInvalid') : undefined}
        {...register('newEmail')}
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
