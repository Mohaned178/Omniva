import { AREA_SHAPES } from '../area-shapes';
import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const doc = fillWith('documents');
const accent = fillWith('assets');

const sheet = 'M18 8h40l18 18v52a5 5 0 01-5 5H18a5 5 0 01-5-5V13a5 5 0 015-5z';

export const DOCUMENT_ART = {
  /** A sheet with a folded corner and lines of text. */
  document: drawn(
    <>
      <path d={sheet} {...doc} />
      <rect x="24" y="52" width="30" height="14" rx="3" {...accent} />
    </>,
    <>
      <path d={sheet} />
      <path d="M58 8v18h18M24 36h20M24 46h36M24 56h36M24 66h22" />
    </>,
  ),
  /** The booklet with its emblem, as the Documents area draws it. */
  passport: AREA_SHAPES.documents,
  /** A card with a round portrait and lines. */
  id_card: drawn(
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" {...doc} />
      <circle cx="30" cy="46" r="12" {...accent} />
    </>,
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" />
      <circle cx="30" cy="42" r="5" />
      <path d="M21 58a9 7 0 0118 0M50 38h24M50 48h24M50 58h16" />
    </>,
  ),
  /** A card with a square portrait and a stripe of categories. */
  driving_licence: drawn(
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" {...doc} />
      <rect x="16" y="32" width="24" height="30" rx="3" {...accent} />
    </>,
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" />
      <rect x="16" y="32" width="24" height="30" rx="3" />
      <path d="M48 36h28M48 46h28M48 56h10M64 56h12" />
    </>,
  ),
  /** A card with a house emblem for the place the permit lets someone stay. */
  residence_permit: drawn(
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" {...doc} />
      <circle cx="30" cy="48" r="15" {...accent} />
    </>,
    <>
      <rect x="8" y="22" width="76" height="50" rx="7" />
      <path d="M21 50l9-9 9 9M24 49v9h12v-9M52 38h24M52 48h24M52 58h14" />
    </>,
  ),
  /** A sheet with a signature line and a seal. */
  contract: drawn(
    <>
      <path d={sheet} {...doc} />
      <circle cx="58" cy="64" r="11" {...accent} />
    </>,
    <>
      <path d={sheet} />
      <path d="M58 8v18h18M24 34h22M24 44h36M24 54h20" />
      <path d="M24 70c4-8 6 4 10-2s4 4 8 0" />
      <circle cx="58" cy="64" r="5" />
    </>,
  ),
  /** A till receipt with a torn edge and a total. */
  receipt_or_invoice: drawn(
    <>
      <path d="M20 8h52v72l-8-5-9 5-9-5-9 5-9-5-8 5z" {...doc} />
      <rect x="28" y="16" width="36" height="14" rx="3" {...accent} />
    </>,
    <>
      <path d="M20 8h52v72l-8-5-9 5-9-5-9 5-9-5-8 5z" />
      <path d="M28 42h36M28 52h36M28 62h18" />
    </>,
  ),
  /** A sheet with a shield laid over its corner. */
  warranty_document: drawn(
    <>
      <path d={sheet} {...doc} />
      <path d="M58 38l18 7v13c0 12-8 18-18 22-10-4-18-10-18-22V45z" {...accent} />
    </>,
    <>
      <path d={sheet} />
      <path d="M24 30h16M24 40h10M24 50h10" />
      <path d="M58 38l18 7v13c0 12-8 18-18 22-10-4-18-10-18-22V45z" />
      <path d="M50 58l6 6 11-12" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
