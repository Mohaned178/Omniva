import { fillWith, type Shapes } from '../overprint';
import { drawn } from './drawn';

const main = fillWith('social');
const accent = fillWith('subscriptions');

export const PEOPLE_ART = {
  /** One person, head and shoulders, with a speech bubble. */
  person: drawn(
    <>
      <circle cx="40" cy="30" r="15" {...main} />
      <path d="M10 82a30 28 0 0160 0z" {...main} />
      <circle cx="70" cy="26" r="14" {...accent} />
    </>,
    <>
      <circle cx="40" cy="30" r="15" />
      <path d="M10 82a30 28 0 0160 0" />
      <path d="M64 26h12M64 32h7" />
    </>,
  ),
} satisfies Readonly<Record<string, Shapes>>;
