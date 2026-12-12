'use client';

import type { ImportBatch } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Mascot } from '@/components/art/mascot';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { ACTIVITY_PATH, APP_HOME_PATH } from '@/lib/routes';
import { IMPORT_TITLE_CLASS } from './import-styles';

/** What an import did, and where to see it and take it back. */
export function ImportDone({ batch }: { readonly batch: ImportBatch }) {
  const t = useTranslations('spreadsheetImport.done');
  return (
    <div className="grid gap-7">
      <PageHeader title={t('heading')} titleClassName={IMPORT_TITLE_CLASS} />
      <section className="bg-primary-tint border-outline shadow-card flex max-w-[712px] items-center gap-6 rounded-[22px] border-2 p-5 md:p-6">
        <div className="grid min-w-0 flex-1 gap-3">
          <p className="text-primary-deep text-eyebrow font-extrabold tracking-[0.1em] uppercase">
            {t('eyebrow')}
          </p>
          <p role="status" className="font-display text-card-title">
            {t('imported', { count: batch.recordCount })}
          </p>
          {batch.skippedCount > 0 ? (
            <p className="text-muted-foreground text-body">
              {t('skipped', { count: batch.skippedCount })}
            </p>
          ) : null}
          <p className="text-muted-foreground text-secondary">
            {t('undoHint')}{' '}
            <Link href={ACTIVITY_PATH} className="text-primary-text underline">
              {t('activity')}
            </Link>
          </p>
          <ButtonLink href={APP_HOME_PATH} className="justify-self-start max-sm:w-full">
            {t('overview')}
          </ButtonLink>
        </div>
        <Mascot size={120} className="hidden shrink-0 sm:block" />
      </section>
    </div>
  );
}
