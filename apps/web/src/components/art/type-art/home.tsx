import { AREA_SHAPES } from '../area-shapes';
import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('home');
const accent = fillWith('assets');

const bolt = 'M56 6L22 52h20l-6 32 36-48H52z';

export const HOME_ART = {
  /** The house, as the Home area draws it. */
  property: AREA_SHAPES.home,
  /** A key: a round bow and a toothed blade. */
  rent_or_mortgage: drawn(
    <>
      <circle cx="28" cy="42" r="20" {...main} />
      <rect x="44" y="34" width="44" height="16" rx="4" {...accent} />
    </>,
    <>
      <circle cx="28" cy="42" r="20" />
      <circle cx="28" cy="42" r="7" />
      <path d="M48 42h40M72 42v14M82 42v10" />
    </>,
  ),
  /** A lightning bolt over a round glow. */
  utility: drawn(
    <>
      <circle cx="38" cy="58" r="24" {...accent} />
      <path d={bolt} {...main} />
    </>,
    <path d={bolt} />,
  ),
} satisfies Readonly<Record<string, Shapes>>;
