import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ContactSection } from '@/components/site/contact-section';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('terms');
  return { title: t('title') };
}

/** The terms, in the order a person asks: what it is, what it costs, what is promised and asked. */
const SECTIONS = ['what', 'free', 'asIs', 'yours', 'leave', 'misuse'] as const;

export default async function TermsPage() {
  const t = await getTranslations('terms');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      {SECTIONS.map((id) => (
        <section key={id} aria-labelledby={`terms-${id}`} className="flex flex-col gap-2">
          <h2 id={`terms-${id}`} className="text-card-title">
            {t(`sections.${id}.heading`)}
          </h2>
          <p className="text-body text-muted-foreground">{t(`sections.${id}.body`)}</p>
        </section>
      ))}
      <ContactSection />
    </SitePage>
  );
}
