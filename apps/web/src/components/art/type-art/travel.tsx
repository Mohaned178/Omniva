import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('travel');
const accent = fillWith('assets');

export const TRAVEL_ART = {
  /** A suitcase with two straps. */
  trip: drawn(
    <>
      <rect x="10" y="26" width="72" height="52" rx="8" {...main} />
      <rect x="24" y="26" width="12" height="52" {...accent} />
      <rect x="56" y="26" width="12" height="52" {...accent} />
    </>,
    <>
      <rect x="10" y="26" width="72" height="52" rx="8" />
      <path d="M34 26v-6a6 6 0 016-6h12a6 6 0 016 6v6M24 26v52M68 26v52" />
    </>,
  ),
  /** A ticket with a notched edge and a tear-off stub. */
  booking: drawn(
    <>
      <path d="M8 24h80v16a8 8 0 000 16v16H8V56a8 8 0 000-16z" {...main} />
      <rect x="62" y="24" width="26" height="48" {...accent} />
    </>,
    <>
      <path d="M8 24h80v16a8 8 0 000 16v16H8V56a8 8 0 000-16z" />
      <path d="M62 28v6M62 42v6M62 56v6M62 66v4M20 40h28M20 52h20" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
