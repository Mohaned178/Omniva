'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { APP_HOME_PATH } from '@/lib/routes';
import { STARTING_POINTS, type StartingPoint } from './first-session-prompts';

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
    <section className="max-w-xl space-y-6">
      <div className="space-y-2">
        <FocusedHeading>{t('heading')}</FocusedHeading>
        <p className="text-muted-foreground">{t('hint')}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {STARTING_POINTS.map((startingPoint) => (
          <li key={startingPoint}>
            <Button
              variant="outline"
              className="h-full w-full"
              onClick={() => {
                onChoose(startingPoint);
              }}
            >
              {t(`choices.${startingPoint}`)}
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="outline" onClick={onSkip}>
          {t('skip')}
        </Button>
        <Link href={APP_HOME_PATH} className="underline" onClick={onLeave}>
          {t('finishLater')}
        </Link>
      </div>
    </section>
  );
}
