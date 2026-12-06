'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { QueryStatus } from '@/components/records/query-status';
import { DevicesPanel } from './devices-panel';
import { PasskeysPanel } from './passkeys-panel';
import { useSecurityOverview } from './security-queries';
import { SecurityLogPanel } from './security-log-panel';
import { SignInDetailsPanel } from './sign-in-details-panel';
import { TwoFactorPanel } from './two-factor-panel';

/** How the user's sign-in is protected, where they are signed in, and what has happened. */
export function SecuritySection() {
  const t = useTranslations('security');
  const headingId = useId();
  const security = useSecurityOverview();

  return (
    <section aria-labelledby={headingId} className="space-y-8">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {security.data === undefined ? (
        <QueryStatus isError={security.isError} />
      ) : (
        <>
          <SignInDetailsPanel isTwoFactorOn={security.data.twoFactor.isOn} />
          <TwoFactorPanel security={security.data} />
          <PasskeysPanel security={security.data} />
        </>
      )}
      <DevicesPanel />
      <SecurityLogPanel />
    </section>
  );
}
