import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppScreenshot } from '@/components/site/app-screenshot';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';
import { StepCard } from '@/components/site/step-card';
import { ButtonLink } from '@/components/ui/button-link';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('how');
  return { title: t('title') };
}

const STEPS = ['one', 'two', 'three', 'four'] as const;

export default async function HowItWorksPage() {
  const t = await getTranslations('how');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <ol aria-label={t('stepsLabel')} className="flex flex-col gap-8">
        {STEPS.map((id, index) => (
          <StepCard
            key={id}
            position={index + 1}
            title={t(`steps.${id}.title`)}
            body={t(`steps.${id}.body`)}
          />
        ))}
      </ol>
      <AppScreenshot
        src="/screenshots/calendar.png"
        alt={t('screenshot.alt')}
        width={1440}
        height={900}
      />
      <ButtonLink href="/sign-up" className="self-start">
        {t('cta')}
      </ButtonLink>
    </SitePage>
  );
}
