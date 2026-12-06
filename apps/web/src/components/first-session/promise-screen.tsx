'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { APP_HOME_PATH, IMPORT_PATH } from '@/lib/routes';

/** What Omniva promises, in plain words, before the user enters anything (spec B19). */
const PROMISES = ['private', 'noAi', 'shared', 'export'] as const;

/** The first thing a new user sees: the privacy promise, with the ways to skip or import. */
export function PromiseScreen({
  onContinue,
  onLeave,
}: {
  readonly onContinue: () => void;
  /** The user leaves the first session by one of its links. */
  readonly onLeave: () => void;
}) {
  const t = useTranslations('firstSession.promise');
  return (
    <section className="max-w-xl space-y-6">
      <div className="space-y-2">
        <FocusedHeading>{t('heading')}</FocusedHeading>
        <p className="text-muted-foreground">{t('intro')}</p>
      </div>
      <ul className="list-disc space-y-2 ps-5">
        {PROMISES.map((promise) => (
          <li key={promise}>{t(`items.${promise}`)}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={onContinue}>{t('continue')}</Button>
        <Link href={IMPORT_PATH} className="underline" onClick={onLeave}>
          {t('import')}
        </Link>
        <Link href={APP_HOME_PATH} className="underline" onClick={onLeave}>
          {t('skip')}
        </Link>
      </div>
    </section>
  );
}
