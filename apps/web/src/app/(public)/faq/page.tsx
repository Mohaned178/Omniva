import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FaqItem } from '@/components/site/faq-item';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('faq');
  return { title: t('title') };
}

const ITEMS = ['what', 'account', 'cost', 'data', 'leave'] as const;

export default async function FaqPage() {
  const t = await getTranslations('faq');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      {ITEMS.map((id, index) => (
        <FaqItem
          key={id}
          question={t(`items.${id}.q`)}
          answer={t(`items.${id}.a`)}
          defaultOpen={index === 0}
        />
      ))}
    </SitePage>
  );
}
