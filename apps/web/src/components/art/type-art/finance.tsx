import { AREA_SHAPES } from '../area-shapes';
import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('finance');
const accent = fillWith('assets');

export const FINANCE_ART = {
  /** The coins, as the Finance area draws them. */
  cost: AREA_SHAPES.finance,
  /** A bank: a pediment over columns on a step. */
  loan: drawn(
    <>
      <path d="M8 36L48 10l40 26z" {...main} />
      <rect x="14" y="38" width="68" height="32" {...accent} />
      <rect x="8" y="70" width="80" height="12" rx="2" {...main} />
    </>,
    <>
      <path d="M8 36L48 10l40 26z" />
      <path d="M24 42v24M40 42v24M56 42v24M72 42v24M8 70h80" />
    </>,
  ),
  /** An envelope with a coin on it. */
  bill: drawn(
    <>
      <rect x="6" y="20" width="76" height="52" rx="6" {...main} />
      <circle cx="68" cy="62" r="18" {...accent} />
    </>,
    <>
      <rect x="6" y="20" width="76" height="52" rx="6" />
      <path d="M6 26l38 26 38-26" />
      <path d="M68 52v20M62 58h9a3 3 0 010 6h-9" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
