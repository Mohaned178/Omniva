'use client';

import type { TestNotificationResult } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { useEmailDelivery, useSendTestNotification } from './settings-queries';

/**
 * Where reminders are emailed, and a test notification so the user knows they arrive (spec
 * D51; GLOSSARY.md, Test notification).
 */
export function EmailDeliverySection() {
  const t = useTranslations('settings.email');
  const headingId = useId();
  const delivery = useEmailDelivery();
  const test = useSendTestNotification();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {delivery.data ? <p>{t('goesTo', { address: delivery.data.address })}</p> : null}
      <Button
        variant="outline"
        onClick={() => {
          test.mutate();
        }}
        disabled={test.isPending}
      >
        {test.isPending ? t('sending') : t('send')}
      </Button>
      <p role="status" className="text-sm">
        {test.data ? <TestOutcome result={test.data} /> : test.isError ? t('failed') : ''}
      </p>
    </section>
  );
}

function TestOutcome({ result }: { readonly result: TestNotificationResult }) {
  const t = useTranslations('settings.email');
  return <>{t(result.outcome, { address: result.sentTo })}</>;
}
