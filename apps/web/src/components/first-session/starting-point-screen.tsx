'use client';

import type { LifeModule } from '@omniva/schemas';
import { Compass } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { areaInk } from '@/lib/modules';
import { APP_HOME_PATH } from '@/lib/routes';
import { FIRST_SESSION_STEPS } from './first-session-card';
import { STARTING_POINTS, type StartingPoint } from './first-session-prompts';

/** The area each way of starting speaks for, so its button wears that area's colours. */
const CHOICE_AREA: Readonly<Record<StartingPoint, LifeModule>> = {
  payingFor: 'subscriptions',
  carAndThings: 'assets',
  gettingOrganized: 'productivity',
  trip: 'travel',
};

/** "What brought you here?": optional, and only decides which Prompts come first (spec B20). */
export function StartingPointScreen({
  onChoose,
  onSkip,
  onLeave,
}: {
  readonly onChoose: (startingPoint: StartingPoint) => void;
  readonly onSkip: () => void;
  /** The user leaves the first session for the Overview. */
  readonly onLeave: () => void;
}) {
  const t = useTranslations('firstSession.startingPoint');
  return (
    <section className="bg-paper-raised border-border mx-auto flex w-full max-w-[620px] flex-col gap-3.5 rounded-3xl border-2 p-5 sm:p-8 md:mt-8">
      <div className="flex items-start gap-2.5">
        <Compass
          aria-hidden="true"
          focusable="false"
          size={22}
          strokeWidth={1.8}
          className="mt-0.5 shrink-0"
        />
        <FocusedHeading className="text-card-title sm:text-card-title">
          {t('heading', { step: FIRST_SESSION_STEPS.startingPoint })}
        </FocusedHeading>
      </div>
      <p className="text-secondary text-muted-foreground">{t('hint')}</p>
      <ul role="list" className="grid gap-2.5 sm:flex sm:flex-wrap">
        {STARTING_POINTS.map((startingPoint) => (
          <li key={startingPoint} className="grid">
            <button
              type="button"
              className="lift border-outline shadow-row text-label rounded-[14px] border-2 px-4 py-3 text-start"
              style={{
                backgroundColor: areaInk(CHOICE_AREA[startingPoint], 'tint'),
                color: areaInk(CHOICE_AREA[startingPoint], 'deep'),
              }}
              onClick={() => {
                onChoose(startingPoint);
              }}
            >
              {t(`choices.${startingPoint}`)}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
        <Button variant="outline" onClick={onSkip}>
          {t('skip')}
        </Button>
        <Link
          href={APP_HOME_PATH}
          className="text-primary-text text-label inline-flex min-h-11 items-center underline"
          onClick={onLeave}
        >
          {t('finishLater')}
        </Link>
      </div>
    </section>
  );
}
