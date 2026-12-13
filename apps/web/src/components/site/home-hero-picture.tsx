import type { LifeModule } from '@omniva/schemas';
import { Calendar, Clock } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { HeroCircles } from '@/components/art';
import { AreaTile } from '@/components/ui/area-mark';
import { StatusPill } from '@/components/ui/status-pill';

const PSEUDO_BUTTON =
  'bg-card text-foreground border-outline shadow-row text-button rounded-md border-2 px-5 py-3';

function ExampleRow({
  module,
  id,
  icon,
  tone,
}: {
  readonly module: LifeModule;
  readonly id: 'passport' | 'insurance';
  readonly icon: typeof Clock;
  readonly tone: 'warning' | 'quiet';
}) {
  const t = useTranslations('home.hero.picture');
  const title = t(`${id}.title`);
  return (
    <div className="bg-card border-outline shadow-row flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[14px] border-2 px-4 py-3">
      <AreaTile module={module} letter={title} className="size-10 text-lg" />
      <span className="flex min-w-32 flex-1 flex-col gap-0.5">
        <span className="text-body leading-[1.27] font-bold">{title}</span>
        <span className="text-secondary text-muted-foreground">{t(`${id}.meta`)}</span>
      </span>
      <span className="text-secondary text-muted-foreground whitespace-nowrap">
        {t(`${id}.when`)}
      </span>
      <StatusPill tone={tone} icon={icon}>
        {t(`${id}.status`)}
      </StatusPill>
    </div>
  );
}

/**
 * The hero picture: an example Coming up list and a decision card over three overprint circles.
 * Not interactive (plan D3): one image for assistive technology, plain markup inside it, and
 * nothing that can be focused or pressed.
 */
export function HomeHeroPicture() {
  const t = useTranslations('home.hero.picture');
  return (
    <div className="max-w-full overflow-hidden px-6 py-5 xl:overflow-visible xl:p-0">
      <div
        role="img"
        aria-label={t('label')}
        className="relative mx-auto flex max-w-105 flex-col gap-4 xl:block xl:h-115 xl:w-135 xl:max-w-none"
      >
        <HeroCircles />
        <div className="bg-card border-outline shadow-card relative flex flex-col gap-2.5 rounded-[22px] border-2 p-5 xl:absolute xl:start-0 xl:top-5 xl:w-115">
          <p aria-hidden="true" className="font-display text-card-title">
            {t('comingUp')}
          </p>
          <div aria-hidden="true" className="flex flex-col gap-2.5">
            <ExampleRow module="documents" id="passport" icon={Clock} tone="warning" />
            <ExampleRow module="finance" id="insurance" icon={Calendar} tone="quiet" />
          </div>
        </div>
        <div
          aria-hidden="true"
          className="bg-primary text-primary-foreground border-outline shadow-card relative flex flex-col gap-2.5 rounded-[22px] border-2 p-5 ms-8 xl:absolute xl:start-47.5 xl:top-67.5 xl:ms-0 xl:w-82.5"
        >
          <p className="text-eyebrow uppercase">{t('decision.eyebrow')}</p>
          <p className="font-display text-card-title">{t('decision.title')}</p>
          <div className="flex flex-wrap gap-2">
            <span className={PSEUDO_BUTTON}>{t('decision.keep')}</span>
            <span className={PSEUDO_BUTTON}>{t('decision.cancel')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
