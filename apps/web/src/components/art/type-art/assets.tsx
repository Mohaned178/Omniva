import { AREA_SHAPES } from '../area-shapes';
import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('assets');
const accent = fillWith('documents');

const wrench = 'M38 6h8v12h4V6h8v16a13 13 0 01-8 12v44a6 6 0 01-12 0V34A13 13 0 0138 22z';

export const ASSET_ART = {
  /** The car, as the Assets area draws it. */
  vehicle: AREA_SHAPES.assets,
  /** A laptop with a phone beside it. */
  electronics: drawn(
    <>
      <rect x="8" y="14" width="62" height="42" rx="5" {...main} />
      <path d="M2 60h74l-5 10H7z" {...main} />
      <rect x="62" y="30" width="22" height="42" rx="5" {...accent} />
    </>,
    <>
      <rect x="8" y="14" width="62" height="42" rx="5" />
      <path d="M2 60h74l-5 10H7z" />
      <rect x="62" y="30" width="22" height="42" rx="5" />
      <path d="M70 66h6" />
    </>,
  ),
  /** A washing machine: a cabinet with a round door and dials. */
  appliance: drawn(
    <>
      <rect x="16" y="8" width="64" height="76" rx="7" {...main} />
      <circle cx="48" cy="54" r="22" {...accent} />
    </>,
    <>
      <rect x="16" y="8" width="64" height="76" rx="7" />
      <circle cx="48" cy="54" r="22" />
      <circle cx="48" cy="54" r="12" />
      <circle cx="28" cy="20" r="3" />
      <path d="M40 20h28" />
    </>,
  ),
  /** A sofa: a back, a seat and two arms. */
  furniture: drawn(
    <>
      <rect x="18" y="16" width="60" height="38" rx="9" {...main} />
      <rect x="6" y="38" width="84" height="26" rx="9" {...accent} />
    </>,
    <>
      <rect x="18" y="16" width="60" height="38" rx="9" />
      <rect x="6" y="38" width="84" height="26" rx="9" />
      <path d="M48 38v26M18 64v10M72 64v10" />
    </>,
  ),
  /** A cut gem. */
  valuable: drawn(
    <>
      <path d="M28 18h40l16 20-36 42L12 38z" {...main} />
      <path d="M28 18h40l-20 20z" {...accent} />
    </>,
    <>
      <path d="M28 18h40l16 20-36 42L12 38z" />
      <path d="M12 38h72M28 18l10 20 10 42 10-42 10-20M38 38l10-20 10 20" />
    </>,
  ),
  /** A spanner with a bolt beside it. */
  maintenance: drawn(
    <>
      <g transform="rotate(40 48 48)">
        <path d={wrench} {...main} />
      </g>
      <circle cx="70" cy="68" r="14" {...accent} />
    </>,
    <>
      <g transform="rotate(40 48 48)">
        <path d={wrench} />
      </g>
      <circle cx="70" cy="68" r="6" />
    </>,
  ),
  /** A box with an arrow leaving it. */
  disposal: drawn(
    <>
      <rect x="8" y="38" width="58" height="44" rx="5" {...main} />
      <path d="M54 8l30 20-30 20V36H40V20h14z" {...accent} />
    </>,
    <>
      <rect x="8" y="38" width="58" height="44" rx="5" />
      <path d="M8 52h58M30 60h14" />
      <path d="M54 8l30 20-30 20V36H40V20h14z" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
