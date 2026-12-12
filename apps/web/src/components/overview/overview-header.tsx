'use client';

import { Search } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { SearchBox } from '@/components/app/sidebar-tools';
import { ButtonLink } from '@/components/ui/button-link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { CAPTURE_PATH } from '@/lib/routes';
import { useGreeting } from './use-greeting';
import { useOverview } from './overview-queries';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * The Overview's head (Figma "Page header"): the date line, the greeting as the page's title with
 * its summary in teal, and, from tablet up, the search field and Quick add. On a phone the top
 * bar's search button covers search and the Add button covers Quick add.
 */
export function OverviewHeader() {
  const t = useTranslations('overview');
  const { now, timeZone, today } = useWorkspaceToday();
  const dates = useDayWording(today);
  const overview = useOverview();
  const greeting = useGreeting(overview.data, { now, timeZone });

  return (
    <header
      data-slot="page-header"
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
    >
      <div className="grid min-w-0 flex-[1_1_26rem] gap-2">
        <p className="text-primary-text text-eyebrow font-extrabold uppercase">
          {dates.dateLine(now, timeZone)}
        </p>
        <FocusedHeading className="text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[30px] md:text-[44px] md:leading-[1.05]">
          {greeting.greeting}
          {greeting.lead === undefined ? null : (
            <>
              {' '}
              <span className="text-primary-text">{greeting.lead}</span>
              {greeting.rest}
            </>
          )}
        </FocusedHeading>
      </div>
      <div className="hidden flex-wrap items-center gap-2.5 md:flex">
        <SearchBox
          where="page"
          label={t('search.label')}
          placeholder={t('search.placeholder')}
          hint={t('search.hint')}
          icon={<Search aria-hidden="true" focusable="false" size={18} strokeWidth={1.5} />}
        />
        <ButtonLink variant="outline" href={CAPTURE_PATH}>
          {t('quickAdd')}
        </ButtonLink>
      </div>
    </header>
  );
}
