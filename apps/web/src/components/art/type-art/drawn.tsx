import type { ReactNode } from 'react';
import type { Shapes } from '../overprint';

/** The outline is drawn on the fills, then nudged off-register, as a second ink print would be. */
const OFF_REGISTER = 'translate(3 3)';

export function drawn(fills: ReactNode, outline: ReactNode): Shapes {
  return { fills, outline: <g transform={OFF_REGISTER}>{outline}</g> };
}
