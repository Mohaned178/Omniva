'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCurrentSession } from '@/components/app/use-current-session';
import { DigestSettingsSection } from '@/components/digest/digest-settings-section';
import { SecuritySection } from '@/components/security/security-section';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { cn } from '@/lib/utils';
import { CalendarFeedCard } from './calendar-feed-card';
import { EmailDeliverySection } from './email-delivery-section';
import { EmailForwardingCard } from './email-forwarding-card';
import { NotificationsCard } from './notifications-card';
import { SettingsForm } from './settings-form';
import { useWorkspaceSettings } from './settings-queries';
import { SignInCard } from './sign-in-card';
import { TimeAndMoneyCard } from './time-and-money-card';
import { YourDataCard } from './your-data-card';

/** Each section the menu jumps to, in the order the cards come: the card's id and its words. */
const SECTIONS = [
  { id: 'notifications', label: 'notifications' },
  { id: 'digest', label: 'digest' },
  { id: 'time-zone-and-money', label: 'timeAndMoney' },
  { id: 'email-delivery', label: 'emailDelivery' },
  { id: 'email-forwarding', label: 'emailForwarding' },
  { id: 'security', label: 'security' },
  { id: 'sign-in', label: 'signIn' },
  { id: 'calendar-feed', label: 'calendarFeed' },
  { id: 'your-data', label: 'yourData' },
] as const;

type Section = (typeof SECTIONS)[number];
const FORWARDING_SECTION_ID = 'email-forwarding';

/**
 * When and how Omniva gets in touch, whether its emails reach the user, how they sign in and who
 * is signed in. On a computer a menu jumps to each card; on a phone or tablet the cards stack.
 */
export function SettingsPage() {
  const t = useTranslations('settings');
  const settings = useWorkspaceSettings();
  // The app shell has loaded the session by now; a server with no domain to receive forwarded
  // email at has forwarding off (ADR 0023), so there is nothing to show.
  const isForwardingOff = useCurrentSession().data?.isEmailForwardingAvailable === false;
  const sections = SECTIONS.filter(({ id }) => !(isForwardingOff && id === FORWARDING_SECTION_ID));

  return (
    <div className="space-y-7">
      <PageHeader title={t('heading')} description={t('description')} />
      <div className="flex items-start gap-6">
        <SectionMenu sections={sections} />
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {settings.data === undefined ? (
            <QueryStatus isError={settings.isError} />
          ) : (
            <SettingsForm settings={settings.data}>
              <NotificationsCard />
              <DigestSettingsSection />
              <TimeAndMoneyCard settings={settings.data} />
            </SettingsForm>
          )}
          <EmailDeliverySection />
          {isForwardingOff ? null : <EmailForwardingCard />}
          <SecuritySection />
          <SignInCard />
          <CalendarFeedCard />
          <YourDataCard />
        </div>
      </div>
    </div>
  );
}

/**
 * Links that jump to each card, on a computer only (Figma "Section menu"). It is a list, not a
 * second navigation: the app's own navigation stays the page's one.
 */
function SectionMenu({ sections }: { readonly sections: readonly Section[] }) {
  const t = useTranslations('settings.menu');
  const [active, setActive] = useState<string>(SECTIONS[0].id);

  return (
    <ul
      aria-label={t('label')}
      className="sticky top-6 hidden w-[220px] shrink-0 flex-col gap-1 lg:flex"
    >
      {sections.map(({ id, label }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            aria-current={active === id ? 'location' : undefined}
            onClick={() => {
              setActive(id);
            }}
            className={cn(
              'text-label flex min-h-9 items-center rounded-[10px] px-3',
              active === id
                ? 'bg-primary-tint text-primary-deep'
                : 'text-foreground hover:bg-muted',
            )}
          >
            {t(label)}
          </a>
        </li>
      ))}
    </ul>
  );
}
