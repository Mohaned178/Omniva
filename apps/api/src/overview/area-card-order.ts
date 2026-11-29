import { LifeModuleSchema, type AreaCard, type LifeModule } from '@omniva/schemas';
import type { AreaArrangement } from './area-cards.js';

/** The areas in the order Omniva ranks them, which is where the ones never moved fall. */
const DEFAULT_AREA_ORDER: readonly LifeModule[] = LifeModuleSchema.options;

/**
 * The cards in the user's order: the areas they named first, as they left them, then the rest
 * in Omniva's own order. An area they named but has no records in use has no card.
 */
export function inUsersOrder(
  cards: readonly Omit<AreaCard, 'isHidden'>[],
  arrangement: AreaArrangement,
): AreaCard[] {
  const chosen = new Map(
    arrangement.map(({ module, isHidden }, position) => [module, { position, isHidden }]),
  );
  const rank = (module: LifeModule): number =>
    chosen.get(module)?.position ?? arrangement.length + DEFAULT_AREA_ORDER.indexOf(module);
  return cards
    .map((card) => ({ ...card, isHidden: chosen.get(card.module)?.isHidden ?? false }))
    .sort((a, b) => rank(a.module) - rank(b.module));
}
