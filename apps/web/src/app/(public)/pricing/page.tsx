import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CheckRow } from '@/components/site/check-row';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';
import { ButtonLink } from '@/components/ui/button-link';
import { SIGN_UP_PATH } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pricing');
  return { title: t('title') };
}

const PROMISES = ['read', 'ads', 'export'] as const;

export default async function PricingPage() {
  const t = await getTranslations('pricing');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <h2 id="promises" className="text-page-title">
        {t('promise.heading')}
      </h2>
      <ul aria-labelledby="promises" className="flex flex-col gap-8">
        {PROMISES.map((id) => (
          <CheckRow key={id}>{t(`promise.items.${id}`)}</CheckRow>
        ))}
      </ul>
      <ButtonLink href={SIGN_UP_PATH} className="self-start">
        {t('cta')}
      </ButtonLink>
    </SitePage>
  );
}
