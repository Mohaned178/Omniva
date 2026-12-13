import { AREA_SHAPES } from '../area-shapes';
import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('subscriptions');
const accent = fillWith('travel');

const shield = 'M48 6l32 12v22c0 22-14 36-32 44C30 76 16 62 16 40V18z';

export const SUBSCRIPTION_ART = {
  /** The card, as the Subscriptions area draws it. */
  subscription: AREA_SHAPES.subscriptions,
  /** A shield with a tick. */
  insurance_policy: drawn(
    <>
      <path d={shield} {...main} />
      <circle cx="48" cy="44" r="16" {...accent} />
    </>,
    <>
      <path d={shield} />
      <path d="M39 44l7 7 12-14" />
    </>,
  ),
  /** A membership card with a star badge. */
  membership: drawn(
    <>
      <rect x="8" y="20" width="80" height="54" rx="7" {...main} />
      <circle cx="64" cy="50" r="16" {...accent} />
    </>,
    <>
      <rect x="8" y="20" width="80" height="54" rx="7" />
      <path d="M64 38l4 8 9 1-6 6 2 9-9-5-9 5 2-9-6-6 9-1z" />
      <path d="M18 36h22M18 48h18M18 60h12" />
    </>,
  ),
  /** A contract sheet with a cog for the service. */
  service_contract: drawn(
    <>
      <rect x="12" y="8" width="48" height="66" rx="6" {...main} />
      <circle cx="62" cy="62" r="20" {...accent} />
    </>,
    <>
      <rect x="12" y="8" width="48" height="66" rx="6" />
      <path d="M22 24h26M22 36h26M22 48h14" />
      <circle cx="62" cy="62" r="8" />
      <path d="M62 38v8M62 78v8M38 62h8M78 62h8M45 45l6 6M73 73l6 6M79 45l-6 6M51 73l-6 6" />
    </>,
  ),
  /** A card with an hourglass running out. */
  free_trial: drawn(
    <>
      <rect x="6" y="28" width="64" height="44" rx="7" {...main} />
      <path
        d="M52 8h30c0 18-8 22-15 34 7 12 15 16 15 34H52c0-18 8-22 15-34C60 30 52 26 52 8z"
        {...accent}
      />
    </>,
    <>
      <rect x="6" y="28" width="64" height="44" rx="7" />
      <path d="M6 42h40" />
      <path d="M52 8h30c0 18-8 22-15 34 7 12 15 16 15 34H52c0-18 8-22 15-34C60 30 52 26 52 8z" />
      <path d="M60 68h14" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
