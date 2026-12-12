import type { LifeModule } from '@omniva/schemas';
import type messages from '../../../../messages/en.json';
import { areaShapes } from '../area-shapes';
import { OverprintSvg, type Shapes } from '../overprint';
import { ASSET_ART } from './assets';
import { DOCUMENT_ART } from './documents';
import { FINANCE_ART } from './finance';
import { HOME_ART } from './home';
import { PEOPLE_ART } from './people';
import { PRODUCTIVITY_ART } from './productivity';
import { SUBSCRIPTION_ART } from './subscriptions';
import { TRAVEL_ART } from './travel';

/** The keys of the built-in Types: the ones the messages name, so a new Type must get a drawing. */
export type BuiltInTypeKey = keyof (typeof messages)['types'];

/**
 * One drawing for each built-in Type, by its key. A family of Types adds its file here; nothing
 * else changes (CODING_STANDARDS.md, open/closed).
 */
export const TYPE_ART: Readonly<Record<BuiltInTypeKey, Shapes>> = {
  ...DOCUMENT_ART,
  ...ASSET_ART,
  ...SUBSCRIPTION_ART,
  ...FINANCE_ART,
  ...HOME_ART,
  ...PRODUCTIVITY_ART,
  ...TRAVEL_ART,
  ...PEOPLE_ART,
};

const drawingFor = (typeKey: string): Shapes | undefined =>
  (TYPE_ART as Readonly<Record<string, Shapes | undefined>>)[typeKey];

/**
 * The drawing for a record's Type. A Type without its own (one the user made) shows the drawing
 * of its home area, and an area without one shows the neutral boxes.
 */
export function TypeArt({
  typeKey,
  homeModule,
  size = 96,
  className,
}: {
  readonly typeKey: string;
  readonly homeModule: LifeModule;
  readonly size?: number | string;
  readonly className?: string | undefined;
}) {
  return (
    <OverprintSvg
      shapes={drawingFor(typeKey) ?? areaShapes(homeModule)}
      size={size}
      className={className}
      slot="type-art"
    />
  );
}
