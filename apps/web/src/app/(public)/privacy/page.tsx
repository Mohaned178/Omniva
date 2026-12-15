import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CheckRow } from '@/components/site/check-row';
import { ContactSection } from '@/components/site/contact-section';
import { DataProcessors } from '@/components/site/data-processors';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: t('title') };
}

const COMMITMENTS = ['sell', 'ai', 'export', 'delete', 'share', 'readOnly'] as const;

export default async function PrivacyPage() {
  const t = await getTranslations('privacy');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <ul aria-label={t('commitmentsLabel')} className="flex flex-col gap-8">
        {COMMITMENTS.map((id) => (
          <CheckRow key={id}>{t(`commitments.${id}`)}</CheckRow>
        ))}
      </ul>
      <DataProcessors />
      <section className="bg-primary-tint border-outline shadow-card flex flex-col gap-2 rounded-[22px] border-2 p-6">
        <h2 className="text-card-title text-primary-deep">{t('analytics.heading')}</h2>
        <p className="text-body">{t('analytics.body')}</p>
      </section>
      <ContactSection />
    </SitePage>
  );
}
