import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppScreenshot } from '@/components/site/app-screenshot';
import { FeatureCard, type FeatureArea } from '@/components/site/feature-card';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('features');
  return { title: t('title') };
}

const ITEMS = [
  { id: 'records', area: 'documents' },
  { id: 'keyDates', area: 'assets' },
  { id: 'links', area: 'travel' },
  { id: 'capture', area: 'home' },
  { id: 'private', area: 'social' },
  { id: 'export', area: 'finance' },
] as const satisfies readonly { readonly id: string; readonly area: FeatureArea }[];

export default async function FeaturesPage() {
  const t = await getTranslations('features');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map(({ id, area }) => (
          <FeatureCard
            key={id}
            area={area}
            title={t(`items.${id}.title`)}
            body={t(`items.${id}.body`)}
          />
        ))}
      </ul>
      <AppScreenshot
        src="/screenshots/overview.png"
        alt={t('screenshot.alt')}
        width={1440}
        height={900}
      />
    </SitePage>
  );
}
