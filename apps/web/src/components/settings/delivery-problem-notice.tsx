'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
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
    <div
      role="alert"
      className="border-destructive text-destructive flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm"
    >
      <p className="flex-1">{t(data.problem.kind, { address: data.address })}</p>
      <Link href={SETTINGS_PATH} className="font-medium underline underline-offset-4">
        {t('link')}
      </Link>
    </div>
  );
}
