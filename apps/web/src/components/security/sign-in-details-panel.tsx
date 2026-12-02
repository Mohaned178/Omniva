'use client';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { FormField } from '@/components/ui/form-field';
import { api } from '@/lib/api';
import { outcomeOf, ProtectedAction } from './protected-action';
import { useRefreshSecurity } from './security-queries';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The password and email address the user signs in with. */
export function SignInDetailsPanel({ isTwoFactorOn }: { readonly isTwoFactorOn: boolean }) {
  const t = useTranslations('security.signInDetails');
  const headingId = useId();
  const refresh = useRefreshSecurity();
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [notice, setNotice] = useState<string>();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-lg font-semibold">
        {t('heading')}
      </h3>
      <div className="flex flex-wrap items-start gap-3">
        <ProtectedAction
          label={t('changePassword')}
          confirmLabel={t('changePasswordConfirm')}
          isTwoFactorOn={isTwoFactorOn}
          isReady={newPassword.length >= MIN_PASSWORD_LENGTH}
          act={async (proof) => {
            const { error, response } = await api.POST('/v1/account/password', {
              body: { ...proof, newPassword },
            });
            if (response.ok) {
              setNewPassword('');
              setNotice(t('passwordChanged'));
              await refresh();
            }
            return outcomeOf(response, error);
          }}
        >
          <FormField
            label={t('newPassword')}
            type="password"
            autoComplete="new-password"
            maxLength={MAX_PASSWORD_LENGTH}
            hint={t('newPasswordHint', { min: MIN_PASSWORD_LENGTH })}
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
            }}
          />
        </ProtectedAction>
        <ProtectedAction
          label={t('changeEmail')}
          confirmLabel={t('changeEmailConfirm')}
          isTwoFactorOn={isTwoFactorOn}
          isReady={EMAIL_PATTERN.test(newEmail.trim())}
          act={async (proof) => {
            const address = newEmail.trim();
            const { error, response } = await api.POST('/v1/account/email', {
              body: { ...proof, newEmail: address },
            });
            if (response.ok) {
              setNewEmail('');
              setNotice(t('emailLinkSent', { address }));
            }
            return outcomeOf(response, error);
          }}
        >
          <FormField
            label={t('newEmail')}
            type="email"
            autoComplete="email"
            value={newEmail}
            onChange={(event) => {
              setNewEmail(event.target.value);
            }}
          />
        </ProtectedAction>
      </div>
      <p role="status" className="text-sm">
        {notice ?? ''}
      </p>
    </section>
  );
}
