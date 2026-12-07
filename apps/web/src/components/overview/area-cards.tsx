'use client';

import type { AreaCard } from '@omniva/schemas';
import { LayoutGrid } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useTypeWording } from '@/components/records/use-type-wording';
import { AreaTile } from '@/components/ui/area-mark';
import { AreaName, useShortAreaName } from '@/components/ui/area-name';
import { Button } from '@/components/ui/button';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { FIRST_SESSION_PATH, modulePath } from '@/lib/routes';
import { useArrangeAreaCards, useOverview } from './overview-queries';
import { rearranged, type AreaCardChange } from './rearranged-areas';
import { useDayWords } from './use-day-words';

/**
 * A card for each area the user has used (spec I27, I125), in their order, with buttons to move
 * or hide them. D11 turns this into Figma's cards with 12-week strips and a Rearrange mode; here
 * it keeps what it did and sits in its place in the layout.
 */
export function AreaCards() {
  const t = useTranslations('overview.areas');
  const overview = useOverview();
  return (
    <SectionCard title={t('heading')} icon={LayoutGrid}>
      {overview.data === undefined ? (
        <QueryStatus isError={overview.isError} shape="rows" />
      ) : (
        <AreaCardList areas={overview.data.areas} />
      )}
    </SectionCard>
  );
}

function AreaCardList({ areas }: { readonly areas: readonly AreaCard[] }) {
  const t = useTranslations('overview.areas');
  const arrange = useArrangeAreaCards();
  const showing = areas.filter(({ isHidden }) => !isHidden);
  const hidden = areas.filter(({ isHidden }) => isHidden);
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
    arrange.mutate(rearranged(areas, module, what));
  }

  return (
    <>
      {arrange.isError ? <p role="alert">{t('failed')}</p> : null}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {showing.map((area, index) => (
          <AreaCardView
            key={area.module}
            area={area}
            isFirst={index === 0}
            isLast={index === showing.length - 1}
            onChange={(what) => {
              change(area.module, what);
            }}
            isBusy={arrange.isPending}
          />
        ))}
      </ul>
      {hidden.length > 0 ? (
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
                isBusy={arrange.isPending}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

interface AreaCardViewProps {
  readonly area: AreaCard;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly isBusy: boolean;
  readonly onChange: (change: AreaCardChange) => void;
}

function AreaCardView({ area, isFirst, isLast, isBusy, onChange }: AreaCardViewProps) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(area.module);
  const wording = useTypeWording();
  const day = useDayWords();
  const shortName = useShortAreaName();
  const { nextKeyDate } = area;
  return (
    <li
      className="border-outline shadow-row grid gap-2 rounded-[14px] border-2 p-3"
      style={{ background: `var(--area-${area.module}-tint)` }}
    >
      <div className="flex items-center gap-3">
        <AreaTile
          module={area.module}
          letter={shortName(area.module)}
          className="size-9 text-base"
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-label" style={{ color: `var(--area-${area.module}-deep)` }}>
            <Link href={modulePath(area.module)} className="underline">
              <AreaName module={area.module} />
            </Link>
          </h3>
          <p className="text-secondary text-muted-foreground">
            {t('records', { count: area.recordCount })}
          </p>
        </div>
      </div>
      {nextKeyDate === null ? (
        <p className="text-secondary">{t('nothingComing')}</p>
      ) : (
        <p className="text-secondary">
          {t('next', {
            title: nextKeyDate.recordTitle,
            field: wording.fieldLabel(nextKeyDate.typeKey, nextKeyDate.fieldKey),
            date: day.long(nextKeyDate.date),
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['earlier', isFirst, 'earlierShort'],
            ['later', isLast, 'laterShort'],
            ['hide', false, 'hideShort'],
          ] as const
        ).map(([change, isEdge, short]) => (
          <Button
            key={change}
            variant="outline"
            className="px-3 py-1 text-sm"
            disabled={isBusy || isEdge}
            aria-label={t(change, { area: name })}
            onClick={() => {
              onChange(change);
            }}
          >
            {t(short)}
          </Button>
        ))}
      </div>
    </li>
  );
}

function HiddenArea(props: {
  readonly module: AreaCard['module'];
  readonly isBusy: boolean;
  readonly onShow: () => void;
}) {
  const t = useTranslations('overview.areas');
  const name = useTranslations('modules')(props.module);
  return (
    <li className="flex items-center gap-3">
      <span>{name}</span>
      <Button
        variant="outline"
        className="px-3 py-1 text-sm"
        disabled={props.isBusy}
        aria-label={t('show', { area: name })}
        onClick={props.onShow}
      >
        {t('showShort')}
      </Button>
    </li>
  );
}
