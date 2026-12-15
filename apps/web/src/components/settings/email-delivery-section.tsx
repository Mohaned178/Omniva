'use client';

import type { TestNotificationResult } from '@omniva/schemas';
import { Check, TriangleAlert, Mail } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { SpamFolderNote } from '@/components/ui/spam-folder-note';
import { StatusPill } from '@/components/ui/status-pill';
import { useEmailDelivery, useSendTestNotification } from './settings-queries';

/**
 * Whether emails reach the user, where reminders are emailed, and a test notification so the user
 * knows they arrive (spec D51, D53; GLOSSARY.md, Test notification, Delivery problem).
 */
export function EmailDeliverySection() {
  const t = useTranslations('settings.email');
  const delivery = useEmailDelivery();
  const test = useSendTestNotification();

  return (
    <SectionCard id="email-delivery" icon={Mail} title={t('heading')} className="scroll-mt-6">
      {delivery.data === undefined ? (
        <QueryStatus isError={delivery.isError} shape="lines" />
      ) : (
        <>
          <div>
            {delivery.data.problem == null ? (
              <StatusPill tone="success" icon={Check}>
                {t('working')}
              </StatusPill>
            ) : (
              <StatusPill tone="warning" icon={TriangleAlert}>
                {t('notWorking')}
              </StatusPill>
            )}
          </div>
          <p className="text-body text-muted-foreground">
            {t('goesTo', { address: delivery.data.address })}
          </p>
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onClick={() => {
            test.mutate();
          }}
          disabled={test.isPending}
        >
          {test.isPending ? t('sending') : t('send')}
        </Button>
        <p role="status" className="text-secondary text-muted-foreground">
          {test.data ? <TestOutcome result={test.data} /> : test.isError ? t('failed') : ''}
        </p>
      </div>
      <SpamFolderNote />
    </SectionCard>
  );
}

function TestOutcome({ result }: { readonly result: TestNotificationResult }) {
  const t = useTranslations('settings.email');
  return <>{t(result.outcome, { address: result.sentTo })}</>;
}
