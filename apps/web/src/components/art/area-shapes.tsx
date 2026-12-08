import type { LifeModule } from '@omniva/schemas';
import type { ReactNode } from 'react';

/**
 * Overprint shapes, one per area: two or three riso inks laid over each other with multiply
 * blending, and an ink outline nudged off-register. Decorative, so hidden from screen readers.
 * Inks are the area tokens; no colour is written here.
 */
const OVERPRINT = { mixBlendMode: 'multiply' } as const;
const INK = 'var(--outline)';
const ink = (area: LifeModule | 'primary') =>
  `var(--${area === 'primary' ? 'primary' : `area-${area}`})`;

type Shapes = { readonly fills: ReactNode; readonly outline: ReactNode };

/** Passport: a booklet with a round emblem. */
const documents: Shapes = {
  fills: (
    <>
      <rect x="22" y="14" width="46" height="62" rx="5" fill={ink('documents')} style={OVERPRINT} />
      <circle cx="52" cy="46" r="17" fill={ink('assets')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <rect x="25" y="17" width="46" height="62" rx="5" />
      <circle cx="55" cy="46" r="10" />
      <path d="M38 66h26" />
    </>
  ),
};

/** Car: a body and cabin on two wheels. */
const assets: Shapes = {
  fills: (
    <>
      <path
        d="M10 56l8-18a8 8 0 017-5h40a8 8 0 017 4l10 17v12H10z"
        fill={ink('assets')}
        style={OVERPRINT}
      />
      <circle cx="30" cy="68" r="10" fill={ink('documents')} style={OVERPRINT} />
      <circle cx="68" cy="68" r="10" fill={ink('documents')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <path d="M13 59l8-18a8 8 0 017-5h40a8 8 0 017 4l10 17v12H13z" />
      <circle cx="33" cy="71" r="10" />
      <circle cx="71" cy="71" r="10" />
    </>
  ),
};

/** Card: a payment card with a stripe. */
const subscriptions: Shapes = {
  fills: (
    <>
      <rect
        x="8"
        y="22"
        width="68"
        height="44"
        rx="7"
        fill={ink('subscriptions')}
        style={OVERPRINT}
      />
      <rect x="24" y="36" width="64" height="40" rx="7" fill={ink('travel')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <rect x="11" y="25" width="68" height="44" rx="7" />
      <path d="M11 38h68" />
    </>
  ),
};

/** Coin: two stacked coins with a mark. */
const finance: Shapes = {
  fills: (
    <>
      <circle cx="38" cy="46" r="27" fill={ink('finance')} style={OVERPRINT} />
      <circle cx="58" cy="52" r="22" fill={ink('assets')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <circle cx="41" cy="49" r="27" />
      <path d="M41 36v26M34 43h11a4 4 0 010 8H34" />
    </>
  ),
};

/** House: a roof over walls with a door. */
const home: Shapes = {
  fills: (
    <>
      <path d="M12 44L46 14l34 30z" fill={ink('home')} style={OVERPRINT} />
      <rect x="20" y="42" width="52" height="36" fill={ink('assets')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <path d="M15 47L49 17l34 30" />
      <path d="M23 45v36h52V45" />
      <rect x="40" y="58" width="14" height="23" />
    </>
  ),
};

/** Checklist: a sheet with ticked lines. */
const productivity: Shapes = {
  fills: (
    <>
      <rect
        x="18"
        y="12"
        width="52"
        height="68"
        rx="6"
        fill={ink('productivity')}
        style={OVERPRINT}
      />
      <circle cx="30" cy="34" r="9" fill={ink('assets')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <rect x="21" y="15" width="52" height="68" rx="6" />
      <path d="M28 38l5 5 9-11M50 36h16M33 62h33M33 72h24" />
    </>
  ),
};

/** Plane: a plane over a sun. */
const travel: Shapes = {
  fills: (
    <>
      <circle cx="62" cy="32" r="20" fill={ink('assets')} style={OVERPRINT} />
      <path d="M8 52l70-26-8 20-24 8 6 18-8 4-14-18-22 4z" fill={ink('travel')} style={OVERPRINT} />
    </>
  ),
  outline: <path d="M11 55l70-26-8 20-24 8 6 18-8 4-14-18-22 4z" />,
};

/** People: two figures, one behind the other. */
const social: Shapes = {
  fills: (
    <>
      <circle cx="34" cy="30" r="13" fill={ink('social')} style={OVERPRINT} />
      <path d="M10 78a24 24 0 0148 0z" fill={ink('social')} style={OVERPRINT} />
      <circle cx="62" cy="36" r="11" fill={ink('subscriptions')} style={OVERPRINT} />
      <path d="M42 78a20 20 0 0140 0z" fill={ink('subscriptions')} style={OVERPRINT} />
    </>
  ),
  outline: (
    <>
      <circle cx="37" cy="33" r="13" />
      <path d="M13 81a24 24 0 0148 0" />
      <circle cx="65" cy="39" r="11" />
    </>
  ),
};

const SHAPES: Readonly<Partial<Record<LifeModule, Shapes>>> = {
  documents,
  assets,
  subscriptions,
  finance,
  home,
  productivity,
  travel,
  social,
};

/** The overprint illustration for an area, or nothing for an area the app does not show yet. */
export function AreaArt({
  module,
  size = 96,
  className,
}: {
  readonly module: LifeModule;
  readonly size?: number;
  readonly className?: string;
}) {
  const shapes = SHAPES[module];
  if (shapes === undefined) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
      data-slot="area-art"
      className={className}
    >
      <g>{shapes.fills}</g>
      <g fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {shapes.outline}
      </g>
    </svg>
  );
}
