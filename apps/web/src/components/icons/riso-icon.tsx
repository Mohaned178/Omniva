import type { ComponentPropsWithoutRef, FunctionComponent, ReactNode } from 'react';

/**
 * Omniva's riso line icons (ADR 0022, visual direction §9): a thick ink outline on a 24px grid and,
 * behind it, one flat ink fill shifted +1.5px in x and y, the way a second riso pass misregisters.
 * Both take `currentColor`, so an icon is ink wherever its text is ink; a component may set
 * `--icon-fill` to tint the fill with an area ink.
 */
export type RisoIconProps = ComponentPropsWithoutRef<'svg'> & {
  readonly size?: number | string;
};

/** The type a component takes when it is handed an icon. */
export type RisoIcon = FunctionComponent<RisoIconProps>;

/** How far the fill sits from the outline, on the 24px grid (a string: it goes into a transform). */
const MISREGISTRATION = '1.5';

type Parts = {
  /** The outline: paths, circles and rects, drawn with the svg's stroke. Not empty. */
  readonly outline: ReactNode;
  /** The flat fill behind it. Left out for glyphs where a fill makes no sense (X, Plus, arrows). */
  readonly fill?: ReactNode;
};

export function createRisoIcon(name: string, { outline, fill }: Parts): RisoIcon {
  function Icon({ size = 24, strokeWidth = 2.25, ...rest }: RisoIconProps) {
    const labelled = rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined;
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={labelled ? undefined : true}
        focusable="false"
        {...rest}
      >
        {fill === undefined ? null : (
          <g
            transform={`translate(${MISREGISTRATION} ${MISREGISTRATION})`}
            fill="var(--icon-fill, currentColor)"
            fillOpacity={0.22}
            stroke="none"
            style={{ mixBlendMode: 'multiply' }}
          >
            {fill}
          </g>
        )}
        {outline}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}
