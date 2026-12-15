import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';
import { ButtonLink } from '@/components/ui/button-link';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('accountDeleted');
  return { title: t('title') };
}

/**
 * Where someone lands once their account is deleted (spec M142). It is public because they no
 * longer have a session, and it asks the API for nothing.
 */
export default async function AccountDeletedPage() {
  const t = await getTranslations('accountDeleted');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <p className="text-body text-muted-foreground">{t('again')}</p>
      <ButtonLink href="/" className="self-start">
        {t('cta')}
      </ButtonLink>
    </SitePage>
  );
}
