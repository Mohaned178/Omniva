'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { areaInk } from '@/lib/modules';
import { APP_HOME_PATH, IMPORT_PATH } from '@/lib/routes';
import {
  FIRST_SESSION_STEPS,
  FirstSessionCard,
  SCREEN_TITLE_CLASS,
  StepEyebrow,
} from './first-session-card';

/** What Omniva promises, in plain words, before the user enters anything (spec B19), each on its own wash. */
type PromiseKey = 'private' | 'noAi' | 'shared' | 'export';

const PROMISES: readonly { readonly key: PromiseKey; readonly area: LifeModule }[] = [
  { key: 'private', area: 'documents' },
  { key: 'noAi', area: 'finance' },
  { key: 'shared', area: 'social' },
  { key: 'export', area: 'travel' },
];

const LINK_CLASS = 'text-primary-text text-label inline-flex min-h-11 items-center underline';

/** The first thing a new user sees: the privacy promise, with the ways to skip or import. */
export function PromiseScreen({
  onContinue,
  onLeave,
}: {
  readonly onContinue: () => void;
  /** The user leaves the first session by one of its links. */
  readonly onLeave: () => void;
}) {
  const t = useTranslations('firstSession.promise');
  return (
    <FirstSessionCard hasMascot>
      <StepEyebrow step={FIRST_SESSION_STEPS.promise} />
      <FocusedHeading className={SCREEN_TITLE_CLASS}>{t('heading')}</FocusedHeading>
      <p className="text-muted-foreground text-body">{t('intro')}</p>
      <ul role="list" className="grid gap-[18px]">
        {PROMISES.map(({ key, area }) => (
          <li
            key={key}
            className="border-border text-label flex items-center gap-3.5 rounded-[14px] border-2 p-3.5"
            style={{ backgroundColor: areaInk(area, 'tint') }}
          >
            <span
              aria-hidden="true"
              className="border-outline shadow-card flex size-7 shrink-0 items-center justify-center rounded-full border-2"
              style={{ backgroundColor: areaInk(area, 'fill') }}
            >
              ✓
            </span>
            {t(`items.${key}`)}
          </li>
        ))}
      </ul>
      <Button className="w-full" onClick={onContinue}>
        {t('continue')}
      </Button>
      <div className="flex flex-wrap items-center justify-center gap-x-5">
        <Link href={IMPORT_PATH} className={LINK_CLASS} onClick={onLeave}>
          {t('import')}
        </Link>
        <Link href={APP_HOME_PATH} className={LINK_CLASS} onClick={onLeave}>
          {t('skip')}
        </Link>
      </div>
    </FirstSessionCard>
  );
}
