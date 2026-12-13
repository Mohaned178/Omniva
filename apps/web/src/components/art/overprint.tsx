import type { LifeModule } from '@omniva/schemas';
import type { ReactNode } from 'react';

/**
 * What every overprint drawing is made of: flat fills in riso inks laid over each other with
 * multiply blending, and an ink outline. Inks are the area tokens; no colour is written here.
 */
export const OVERPRINT = { mixBlendMode: 'multiply' } as const;
export const INK = 'var(--outline)';

export const ink = (area: LifeModule | 'primary') =>
  `var(--${area === 'primary' ? 'primary' : `area-${area}`})`;

/** Props that fill a shape with an ink and let the inks beneath show through. */
export const fillWith = (area: LifeModule | 'primary') =>
  ({ fill: ink(area), style: OVERPRINT }) as const;

export type Shapes = { readonly fills: ReactNode; readonly outline: ReactNode };

/** One drawing: decorative, so hidden from screen readers. */
export function OverprintSvg({
  shapes,
  size,
  className,
  slot,
}: {
  readonly shapes: Shapes;
  readonly size: number | string;
  readonly className?: string | undefined;
  readonly slot: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
      data-slot={slot}
      className={className}
    >
      <g>{shapes.fills}</g>
      <g fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {shapes.outline}
      </g>
    </svg>
  );
}
