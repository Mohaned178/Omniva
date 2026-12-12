'use client';

import type { CurrentSession } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useRefreshSecurity } from './security-queries';

/**
 * Announces a Second-factor reset under way on every Device, with a way to stop it at once,
 * so someone who has taken the password cannot quietly remove the second factor (spec A12).
 */
export function SecondFactorResetNotice({ session }: { readonly session: CurrentSession }) {
  const t = useTranslations('security.resetNotice');
  const format = useFormatter();
  const refresh = useRefreshSecurity();
  const [isCancelling, setIsCancelling] = useState(false);
  const reset = session.pendingSecondFactorReset;
  if (reset === null) return null;

  async function cancel(): Promise<void> {
    setIsCancelling(true);
    await api.POST('/v1/security/second-factor-reset/cancellation');
    await refresh();
    setIsCancelling(false);
  }

  const completesAt = format.dateTime(new Date(reset.completesAt), {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return (
    <div
      role="alert"
      className="border-destructive text-destructive flex flex-wrap items-center gap-3 rounded-md border-2 p-3 text-secondary"
    >
      <p className="flex-1">{t('body', { completesAt })}</p>
      <Button variant="outline" disabled={isCancelling} onClick={() => void cancel()}>
        {t('cancel')}
      </Button>
    </div>
  );
}
