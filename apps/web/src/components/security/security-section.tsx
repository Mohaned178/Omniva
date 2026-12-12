'use client';

import { ShieldCheck } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { DevicesPanel } from './devices-panel';
import { PasskeysPanel } from './passkeys-panel';
import { useSecurityOverview } from './security-queries';
import { SecurityLogPanel } from './security-log-panel';
import { SignInDetailsPanel } from './sign-in-details-panel';
import { TwoFactorPanel } from './two-factor-panel';

/** How the user's sign-in is protected, where they are signed in, and what has happened. */
export function SecuritySection() {
  const t = useTranslations('security');
  const security = useSecurityOverview();

  return (
    <SectionCard
      id="security"
      icon={ShieldCheck}
      title={t('heading')}
      className="scroll-mt-6 gap-6 [&>section]:border-divider-soft [&>section+section]:border-t-2 [&>section+section]:pt-6"
    >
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
    </SectionCard>
  );
}
