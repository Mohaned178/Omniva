import { areaInk } from '@/lib/modules';
import type { DayStripEntry } from './day-strip';

/** Two kinds of mark fit a small day cell; a day with more shows the first two. */
const MARKS_PER_DAY = 2;

/** The marks a day shows: one per kind and area, the first two. */
export function distinctMarks(entries: readonly DayStripEntry[]): readonly DayStripEntry[] {
  return entries
    .filter(
      (entry, index) =>
        entries.findIndex(({ kind, module }) => kind === entry.kind && module === entry.module) ===
        index,
    )
    .slice(0, MARKS_PER_DAY);
}

/** 8px mark: a circle for an Event, a diamond for a Key date, filled in the area's ink. */
export function EntryMark({ kind, module }: Pick<DayStripEntry, 'kind' | 'module'>) {
  const common = { fill: areaInk(module, 'fill'), stroke: 'var(--outline)', strokeWidth: 1 };
  return (
    <svg
      width="8"
      height="8"
      viewBox="0 0 8 8"
      focusable="false"
      aria-hidden="true"
      data-mark={kind}
    >
      {kind === 'event' ? (
        <circle cx="4" cy="4" r="3.5" {...common} />
      ) : (
        <polygon points="4,0.5 7.5,4 4,7.5 0.5,4" {...common} />
      )}
    </svg>
  );
}
