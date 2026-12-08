'use client';

import { datedWeeksAhead } from '@omniva/domain-rules';
import type { AreaCard, CalendarEntry } from '@omniva/schemas';
import { LayoutGrid } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AreaTile } from '@/components/ui/area-mark';
import { AreaName, useShortAreaName } from '@/components/ui/area-name';
import { buttonClassName } from '@/components/ui/button-styles';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { areaInk } from '@/lib/modules';
import { FIRST_SESSION_PATH, modulePath } from '@/lib/routes';
import { AreaStrip, STRIP_WEEKS } from './area-strip';
import { useArrangeAreaCards, useOverview } from './overview-queries';
import { rearranged, type AreaCardChange } from './rearranged-areas';
import { useOverviewCalendar } from './use-overview-calendar';
import { useWorkspaceToday } from './use-workspace-today';

/** The cards' own move and hide buttons, shown only while the user rearranges. */
const MOVE_BUTTONS = [
  ['earlier', 'earlierShort'],
  ['later', 'laterShort'],
  ['hide', 'hideShort'],
] as const;

/**
 * A card for each area the user has used (spec I27, I125), in their order: its tile, the next
 * date, and the twelve weeks ahead as a strip (story 149). "Rearrange" opens a mode where each
 * card has buttons to move or hide it and the hidden areas can be shown again; there is no
 * dragging (WCAG 2.5.7), and at rest the cards carry no buttons.
 */
export function AreaCards() {
  const t = useTranslations('overview.areas');
  const overview = useOverview();
  const [isRearranging, setIsRearranging] = useState(false);
  const hasAreas = overview.data !== undefined && overview.data.areas.length > 0;
  return (
    <SectionCard
      title={t('heading')}
      icon={LayoutGrid}
      className="gap-2.5"
      action={
        hasAreas ? (
          <button
            type="button"
            onClick={() => {
              setIsRearranging((was) => !was);
            }}
            className="text-primary-text -my-2.5 inline-flex min-h-11 items-center underline underline-offset-2"
          >
            {isRearranging ? t('done') : t('rearrange')}
          </button>
        ) : undefined
      }
    >
      {overview.data === undefined ? (
        <QueryStatus isError={overview.isError} shape="rows" />
      ) : (
        <AreaCardList areas={overview.data.areas} isRearranging={isRearranging} />
      )}
    </SectionCard>
  );
}

function AreaCardList({
  areas,
  isRearranging,
}: {
  readonly areas: readonly AreaCard[];
  readonly isRearranging: boolean;
}) {
  const t = useTranslations('overview.areas');
  const arrange = useArrangeAreaCards();
  const root = useRef<HTMLDivElement>(null);
  const focusAfterArranging = useRef<string | null>(null);
  const showing = areas.filter(({ isHidden }) => !isHidden);
  const hidden = areas.filter(({ isHidden }) => isHidden);

  // Arranging changes what is on screen after the Overview reloads, which can move or disable the
  // button just pressed; focus goes back to the button that carries on the user's step.
  useEffect(() => {
    const key = focusAfterArranging.current;
    if (key === null) return;
    focusAfterArranging.current = null;
    root.current?.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)?.focus();
  }, [areas]);

  if (areas.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground">{t('none')}</p>
        <Link href={FIRST_SESSION_PATH} className="text-primary-text font-bold underline">
          {t('startFirstSession')}
        </Link>
      </div>
    );
  }

  function change(module: AreaCard['module'], what: AreaCardChange): void {
    if (arrange.isPending) return;
    focusAfterArranging.current = `${module}:${focusedAfter(what)}`;
    arrange.mutate(rearranged(areas, module, what), {
      onError: () => {
        focusAfterArranging.current = null;
      },
    });
  }

  return (
    <div ref={root} className="grid gap-2.5">
      {arrange.isError ? <p role="alert">{t('failed')}</p> : null}
      {showing.length === 0 && !isRearranging ? (
        <p className="text-muted-foreground">{t('allHidden')}</p>
      ) : null}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        {showing.map((area, index) => (
          <AreaCardView
            key={area.module}
            area={area}
            isRearranging={isRearranging}
            isFirst={index === 0}
            isLast={index === showing.length - 1}
            onChange={(what) => {
              change(area.module, what);
            }}
          />
        ))}
      </ul>
      {isRearranging && hidden.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-label">{t('hiddenHeading')}</h3>
          <ul className="space-y-1">
            {hidden.map(({ module }) => (
              <HiddenArea
                key={module}
                module={module}
                onShow={() => {
                  change(module, 'show');
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Which button of the same area takes focus once the change is made. */
function focusedAfter(change: AreaCardChange): string {
  if (change === 'hide') return 'show';
  if (change === 'show') return 'hide';
  return change;
}

interface AreaCardViewProps {
  readonly area: AreaCard;
  readonly isRearranging: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onChange: (change: AreaCardChange) => void;
}

function AreaCardView({ area, isRearranging, isFirst, isLast, onChange }: AreaCardViewProps) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(area.module);
  const { today } = useWorkspaceToday();
  const dates = useDayWording(today);
  const shortName = useShortAreaName();
  const weeks = useAreaWeeks(area.module);
  const { nextKeyDate } = area;
  const isAtEdge = { earlier: isFirst, later: isLast, hide: false };
  return (
    <li
      className="border-outline shadow-row grid gap-3 rounded-[14px] border-2 p-3"
      style={{
        background: areaInk(area.module, 'tint'),
        color: areaInk(area.module, 'deep'),
      }}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <AreaTile
          module={area.module}
          letter={shortName(area.module)}
          tone="fill"
          className="size-9 text-base"
        />
        <div className="flex min-w-[177px] flex-1 flex-col gap-0.5">
          <h3 className="text-label">
            <Link
              href={modulePath(area.module)}
              className="relative after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:underline"
            >
              <AreaName module={area.module} />
            </Link>
          </h3>
          <p className="text-secondary text-muted-foreground">
            {nextKeyDate === null
              ? t('nothingComing')
              : t('next', { title: nextKeyDate.recordTitle, date: dates.short(nextKeyDate.date) })}
          </p>
          {weeks === undefined ? null : <AreaStrip module={area.module} weeks={weeks} />}
        </div>
        <p className="text-secondary ms-auto shrink-0 self-center">
          {t('records', { count: area.recordCount })}
        </p>
      </div>
      {isRearranging ? (
        <div className="flex flex-wrap gap-2">
          {MOVE_BUTTONS.map(([change, short]) => (
            <button
              key={change}
              type="button"
              data-focus-key={`${area.module}:${change}`}
              aria-disabled={isAtEdge[change] ? true : undefined}
              aria-label={t(change, { area: name })}
              className={buttonClassName(
                'outline',
                'px-3 py-1 text-sm aria-disabled:cursor-default aria-disabled:opacity-60',
              )}
              onClick={() => {
                if (!isAtEdge[change]) onChange(change);
              }}
            >
              {t(short)}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/**
 * How many dated entries fall in each of the next twelve weeks for an area, from the page's one
 * calendar request; `undefined` until it has answered or when it failed, so no strip claims an
 * empty twelve weeks it never read. An entry known only to its month is on no week.
 */
function useAreaWeeks(module: AreaCard['module']): readonly number[] | undefined {
  const { today } = useWorkspaceToday();
  const calendar = useOverviewCalendar();
  if (calendar.data === undefined) return undefined;
  const days = calendar.data.entries
    .filter((entry: CalendarEntry) => entry.module === module && entry.precision === 'exact')
    .map(({ date }) => date);
  return datedWeeksAhead(today, days, STRIP_WEEKS);
}

function HiddenArea(props: { readonly module: AreaCard['module']; readonly onShow: () => void }) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(props.module);
  return (
    <li className="flex items-center gap-3">
      <span>{name}</span>
      <button
        type="button"
        data-focus-key={`${props.module}:show`}
        aria-label={t('show', { area: name })}
        className={buttonClassName('outline', 'px-3 py-1 text-sm')}
        onClick={props.onShow}
      >
        {t('showShort')}
      </button>
    </li>
  );
}
