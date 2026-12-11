'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { SETTINGS_PATH } from '@/lib/routes';
import { useVerifyForwardingSender } from './forwarding-queries';

/**
 * Confirms the token from the emailed link with the API. It is a POST from the page, never the
 * link itself, so mail scanners that follow links change nothing.
 */
export function SenderVerification() {
  const t = useTranslations('settings.verifySender');
  const token = useSearchParams().get('token') ?? '';
  const verify = useVerifyForwardingSender();
  const hasStarted = useRef(false);
  const { mutate } = verify;

  useEffect(() => {
    // A token is confirmed once, even when React runs effects twice in development.
    if (hasStarted.current) return;
    hasStarted.current = true;
    mutate(token);
  }, [token, mutate]);

  if (verify.isSuccess || verify.isError) {
    const hasFailed = verify.isError;
    return (
      <div className="space-y-7">
        <PageHeader
          title={hasFailed ? t('failedHeading') : t('successHeading')}
          description={hasFailed ? t('failedBody') : t('successBody')}
        />
        <div>
          <ButtonLink href={SETTINGS_PATH} variant="outline">
            {t('back')}
          </ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <SectionCard title={t('title')}>
      <p role="status" className="text-body text-muted-foreground">
        {t('verifying')}
      </p>
    </SectionCard>
  );
}
