'use client';

import type { LifeModule } from '@omniva/schemas';
import { useFormatter } from 'next-intl';
import { useDayWording } from '@/components/ui/use-day-wording';
import { areaInk } from '@/lib/modules';
import { cn } from '@/lib/utils';

/** A calendar date, or a month when the day is not known (month-only precision). */
export type TileDate = {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  readonly day?: number;
};

/**
 * A date tile ("MAR / 18") in the area's tint and deep ink. A month-only date shows the month
 * alone. The full date is there for screen readers, so the tile is never the only carrier.
 */
export function DateTile({
  module,
  date,
  className,
}: {
  readonly module: LifeModule;
  readonly date: TileDate;
  readonly className?: string;
}) {
  const format = useFormatter();
  const dates = useDayWording();
  const moment = new Date(Date.UTC(date.year, date.month - 1, date.day ?? 1));
  const month = format.dateTime(moment, { month: 'short', timeZone: 'UTC' });
  const iso = `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day ?? 1).padStart(2, '0')}`;
  const full = date.day === undefined ? dates.month(iso) : dates.dated(iso);

  return (
    <span
      data-slot="date-tile"
      className={cn(
        'border-outline flex size-12 shrink-0 flex-col items-center justify-center rounded-[10px] border-2 leading-none',
        className,
      )}
      style={{ background: areaInk(module, 'tint'), color: areaInk(module, 'deep') }}
    >
      <span className="sr-only">{full}</span>
      <span aria-hidden="true" className="text-eyebrow font-extrabold uppercase">
        {month}
      </span>
      {date.day === undefined ? null : (
        <span aria-hidden="true" className="font-display mt-0.5 text-lg font-extrabold">
          {date.day}
        </span>
      )}
    </span>
  );
}
