'use client';

import { useTranslations } from 'next-intl';
import { useTypes } from '@/components/records/record-queries';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { CAPTURE_PATH } from '@/lib/routes';
import { CaptureCard } from './capture-card';
import { useInbox } from './capture-queries';

/** The Inbox (spec F69): what was captured and is not sorted yet; sorting makes a record. */
export function InboxPage() {
  const t = useTranslations('inbox');
  const inbox = useInbox();
  const types = useTypes();

  if (inbox.data === undefined || types.data === undefined) {
    return (
      <section className="grid gap-7">
        <PageHeader title={t('heading')} description={t('intro')} />
        <QueryStatus isError={inbox.isError || types.isError} />
      </section>
    );
  }

  // Nothing waiting: the card is the page, as in Figma; the heading stays for screen readers.
  if (inbox.data.length === 0) {
    return (
      <section className="grid gap-7 md:h-full md:content-center">
        <FocusedHeading className="sr-only">{t('heading')}</FocusedHeading>
        <EmptyState
          title={t('empty')}
          description={t('emptyBody')}
          action={<ButtonLink href={CAPTURE_PATH}>{t('add')}</ButtonLink>}
        />
      </section>
    );
  }

  return (
    <section className="grid gap-7">
      <PageHeader
        eyebrow={t('waiting', { count: inbox.data.length })}
        title={t('heading')}
        description={t('intro')}
        actions={<ButtonLink href={CAPTURE_PATH}>{t('add')}</ButtonLink>}
      />
      <ul aria-label={t('listLabel')} className="grid gap-7">
        {inbox.data.map((capture) => (
          <CaptureCard key={capture.id} capture={capture} types={types.data} />
        ))}
      </ul>
    </section>
  );
}
