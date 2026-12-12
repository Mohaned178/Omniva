import type { LifeModule } from '@omniva/schemas';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppScreenshot } from '@/components/site/app-screenshot';
import { PageIntro } from '@/components/site/page-intro';
import { SitePage } from '@/components/site/site-page';
import { StepCard } from '@/components/site/step-card';
import { ButtonLink } from '@/components/ui/button-link';
import { SIGN_UP_PATH } from '@/lib/routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('how');
  return { title: t('title') };
}

/** Each step wears the ink of the area it touches. */
const STEPS = [
  { id: 'one', area: 'documents' },
  { id: 'two', area: 'assets' },
  { id: 'three', area: 'finance' },
  { id: 'four', area: 'travel' },
] as const satisfies readonly { readonly id: string; readonly area: LifeModule }[];

export default async function HowItWorksPage() {
  const t = await getTranslations('how');
  return (
    <SitePage>
      <PageIntro heading={t('heading')} intro={t('intro')} />
      <ol aria-label={t('stepsLabel')} className="flex flex-col gap-8">
        {STEPS.map(({ id, area }, index) => (
          <StepCard
            key={id}
            area={area}
            position={index + 1}
            title={t(`steps.${id}.title`)}
            body={t(`steps.${id}.body`)}
          />
        ))}
      </ol>
      <AppScreenshot src="/screenshots/calendar.png" alt={t('screenshot.alt')} />
      <ButtonLink href={SIGN_UP_PATH} className="self-start">
        {t('cta')}
      </ButtonLink>
    </SitePage>
  );
}
