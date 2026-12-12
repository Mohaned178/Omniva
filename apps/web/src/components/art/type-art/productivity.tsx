import { AREA_SHAPES } from '../area-shapes';
import type { Shapes } from '../overprint';

export const PRODUCTIVITY_ART = {
  /** The checklist, as the Productivity area draws it. */
  task: AREA_SHAPES.productivity,
} satisfies Readonly<Record<string, Shapes>>;
