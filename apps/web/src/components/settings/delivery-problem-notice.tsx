'use client';

import { MailWarning } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { SETTINGS_PATH } from '@/lib/routes';
import { useEmailDelivery } from './settings-queries';

/**
 * Tells the user, on every page, when emails to them are not getting through, so they can fix
 * their address (spec D53; GLOSSARY.md, Delivery problem). Reminders still reach the app.
 */
export function DeliveryProblemNotice() {
  const t = useTranslations('settings.deliveryProblem');
  const { data } = useEmailDelivery();
  if (data?.problem == null) return null;

  return (
    <NoticeStrip
      role="alert"
      icon={MailWarning}
      action={
        <Link href={SETTINGS_PATH} className="underline underline-offset-4">
          {t('link')}
        </Link>
      }
    >
      {t(data.problem.kind, { address: data.address })}
    </NoticeStrip>
  );
}
