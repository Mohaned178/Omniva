import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { areaInk } from '@/lib/modules';
import { cn } from '@/lib/utils';

/** How the strip reads: twelve weeks, a cell each (frontend plan §4, story 149). */
export const STRIP_WEEKS = 12;

/**
 * One area's twelve weeks ahead as cells: empty, one dated entry (the area's ink), or two or more
 * (its deep ink). The cells carry no words, so they are hidden from a screen reader, which gets a
 * sentence summing them up instead.
 */
export function AreaStrip({
  module,
  weeks,
}: {
  readonly module: LifeModule;
  /** The dated entries in each week, first week first. */
  readonly weeks: readonly number[];
}) {
  const t = useTranslations('overview.areas');
  const datedWeeks = weeks.filter((count) => count > 0).length;
  return (
    <>
      <div
        aria-hidden="true"
        data-slot="area-strip"
        className="grid w-full max-w-[177px] grid-cols-12 gap-[3px] pt-1"
      >
        {weeks.map((count, week) => (
          <span
            key={week}
            data-dated={count}
            className={cn(
              'bg-card border-outline h-2 rounded-[2px]',
              count === 0 ? 'border-[0.5px] opacity-60' : 'border',
            )}
            style={
              count === 0
                ? undefined
                : { background: areaInk(module, count > 1 ? 'deep' : 'fill') }
            }
          />
        ))}
      </div>
      <p className="sr-only">{t('weeks', { count: datedWeeks })}</p>
    </>
  );
}
