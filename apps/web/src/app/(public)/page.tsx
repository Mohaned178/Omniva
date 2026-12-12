import type { LifeModule } from '@omniva/schemas';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HomeHeroPicture } from '@/components/site/home-hero-picture';
import { AreaMark } from '@/components/ui/area-mark';
import { ButtonLink } from '@/components/ui/button-link';
import { APP_MODULES, areaInk } from '@/lib/modules';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home');
  return { title: t('title') };
}

/** Each pillar's card takes one area's tint, so the three read as separate ideas. */
const PILLARS = [
  { id: 'connected', area: 'documents' },
  { id: 'reminders', area: 'assets' },
  { id: 'control', area: 'social' },
] as const satisfies readonly { id: string; area: LifeModule }[];

const SECTION = 'px-4 sm:px-8 xl:px-16';
const SECTION_TITLE = 'text-page-title';

export default async function HomePage() {
  const t = await getTranslations('home');
  const site = await getTranslations('site');
  const modules = await getTranslations('modules');
  return (
    <>
      <section
        className={`${SECTION} flex flex-col gap-10 pt-8 pb-14 xl:flex-row xl:items-center xl:gap-14 xl:pt-14 xl:pb-20`}
      >
        <div className="flex flex-col items-start gap-5 xl:flex-1">
          <p className="text-eyebrow text-primary-text uppercase">{t('hero.eyebrow')}</p>
          <h1 className="text-site-hero">
            {t.rich('hero.heading', {
              accent: (chunks) => <span className="text-primary-text">{chunks}</span>,
            })}
          </h1>
          <p className="text-body text-muted-foreground">{t('hero.body')}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/sign-up">{site('getStarted')}</ButtonLink>
            <ButtonLink href="/how-it-works" variant="outline">
              {t('hero.secondary')}
            </ButtonLink>
          </div>
        </div>
        <HomeHeroPicture />
      </section>

      <section className={`${SECTION} flex flex-col gap-7 pb-14 xl:pb-18`}>
        <h2 className={SECTION_TITLE}>{t('pillars.heading')}</h2>
        <div className="grid gap-5 xl:grid-cols-3">
          {PILLARS.map(({ id, area }) => (
            <article
              key={id}
              className="border-outline shadow-card flex flex-col gap-3 rounded-[22px] border-2 p-7"
              style={{ background: areaInk(area, 'tint') }}
            >
              <span
                aria-hidden="true"
                className="border-outline size-11 rounded-[12px] border-2"
                style={{ background: areaInk(area, 'fill') }}
              />
              <h3 className="text-card-title" style={{ color: areaInk(area, 'deep') }}>
                {t(`pillars.items.${id}.title`)}
              </h3>
              <p className="text-body">{t(`pillars.items.${id}.body`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={`${SECTION} flex flex-col gap-5 pb-14 xl:pb-18`}>
        <h2 className={SECTION_TITLE}>{t('areas.heading')}</h2>
        <ul aria-label={t('areas.label')} className="flex flex-wrap gap-3">
          {APP_MODULES.map((area) => (
            <li
              key={area}
              className="text-label border-outline shadow-row inline-flex items-center gap-2.5 rounded-[16px] border-2 px-4.5 py-3.5"
              style={{ background: areaInk(area, 'tint'), color: areaInk(area, 'deep') }}
            >
              <AreaMark module={area} className="size-4 border-[1.5px]" />
              {modules(area)}
            </li>
          ))}
        </ul>
      </section>

      <section className={`${SECTION} pb-14 xl:pb-20`}>
        <div className="bg-primary-tint border-outline shadow-card flex flex-col items-center gap-4 rounded-[28px] border-2 px-6 py-10 text-center sm:px-10 sm:py-14">
          <h2 className={SECTION_TITLE}>{t('cta.heading')}</h2>
          <p className="text-body text-muted-foreground">{t('cta.body')}</p>
          <ButtonLink href="/sign-up">{t('cta.button')}</ButtonLink>
        </div>
      </section>
    </>
  );
}
