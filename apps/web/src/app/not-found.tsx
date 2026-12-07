import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LostPageArt } from '@/components/art/lost-page-art';
import { ButtonLink } from '@/components/ui/button-link';
import { APP_HOME_PATH } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notFoundPage');
  return { title: t('title') };
}

/**
 * Every unknown address. It renders no personal data and checks no session, so it is the same
 * for everyone (ADR 0019); both ways out are offered.
 */
export default async function NotFound() {
  const t = await getTranslations('notFoundPage');
  return (
    <main className="mx-auto grid min-h-screen max-w-xl content-center justify-items-center gap-5 px-4 py-16 text-center">
      <LostPageArt />
      <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-page-title">
        {t('heading')}
      </h1>
      <p className="text-muted-foreground text-[length:var(--text-body)]">{t('body')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href={APP_HOME_PATH}>{t('overview')}</ButtonLink>
        <ButtonLink href="/" variant="outline">
          {t('home')}
        </ButtonLink>
      </div>
    </main>
  );
}
