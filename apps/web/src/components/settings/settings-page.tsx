'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { DigestSettingsSection } from '@/components/digest/digest-settings-section';
import { QueryStatus } from '@/components/records/query-status';
import { SecuritySection } from '@/components/security/security-section';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { EmailDeliverySection } from './email-delivery-section';
import { NotificationTimesForm } from './notification-times-form';
import { useWorkspaceSettings } from './settings-queries';

/** When Omniva notifies the user, whether its emails reach them, and how they sign in. */
export function SettingsPage() {
  const t = useTranslations('settings');
  const whenHeadingId = useId();
  const settings = useWorkspaceSettings();

  return (
    <div className="space-y-10">
      <FocusedHeading>{t('heading')}</FocusedHeading>
      <section aria-labelledby={whenHeadingId} className="space-y-4">
        <h2 id={whenHeadingId} className="text-xl font-semibold">
          {t('when.heading')}
        </h2>
        {settings.data === undefined ? (
          <QueryStatus isError={settings.isError} />
        ) : (
          <NotificationTimesForm settings={settings.data} />
        )}
      </section>
      <DigestSettingsSection />
      <EmailDeliverySection />
      <SecuritySection />
    </div>
  );
}
