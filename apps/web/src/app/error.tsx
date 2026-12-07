'use client';

import { useTranslations } from 'next-intl';
import { LostPageArt } from '@/components/art/lost-page-art';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { APP_HOME_PATH } from '@/lib/routes';

/** A page broke while rendering. Calm words, a way to retry, a way out; nothing from the error is shown. */
export default function ErrorPage({
  reset,
}: {
  readonly error: Error;
  readonly reset: () => void;
}) {
  const t = useTranslations('errorPage');
  return (
    <main className="mx-auto grid min-h-screen max-w-xl content-center justify-items-center gap-5 px-4 py-16 text-center">
      <LostPageArt />
      <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-page-title">
        {t('heading')}
      </h1>
      <p className="text-muted-foreground text-[length:var(--text-body)]">{t('body')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>{t('retry')}</Button>
        <ButtonLink href={APP_HOME_PATH} variant="outline">
          {t('overview')}
        </ButtonLink>
      </div>
    </main>
  );
}
