import type { AreaCard } from '@omniva/schemas';

/** What the user does to one area card. */
export type AreaCardChange = 'hide' | 'show' | 'earlier' | 'later';

type Arrangement = readonly Pick<AreaCard, 'module' | 'isHidden'>[];

/**
 * The areas, all of them in their order, once the change is made to one. Moving swaps the card
 * with its neighbour among the cards still showing, so a hidden one never takes a step.
 */
export function rearranged(
  areas: readonly AreaCard[],
  module: AreaCard['module'],
  change: AreaCardChange,
): Arrangement {
  const arranged: Arrangement = areas.map(({ module: area, isHidden }) => ({
    module: area,
    isHidden,
  }));
  if (change === 'hide' || change === 'show') {
    return arranged.map((area) =>
      area.module === module ? { module, isHidden: change === 'hide' } : area,
    );
  }
  const visible = arranged.filter(({ isHidden }) => !isHidden);
  const from = visible.findIndex((area) => area.module === module);
  const to = change === 'earlier' ? from - 1 : from + 1;
  const neighbour = visible[to];
  if (from < 0 || neighbour === undefined) return arranged;
  return arranged.map((area) => {
    if (area.module === module) return neighbour;
    return area.module === neighbour.module ? (visible[from] ?? area) : area;
  });
}
