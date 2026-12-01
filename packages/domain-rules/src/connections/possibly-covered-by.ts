import { COVERS, LOCATED_AT, type CoverLink } from './cover-link.js';

/** A policy that may cover an item, and the property it covers that the item is located at. */
export interface PossibleCover {
  readonly policyId: string;
  readonly propertyId: string;
}

/**
 * The policies that may cover an item because they cover a property it is located at
 * (GLOSSARY.md, Inferred connection). It is a possibility to check, never a fact, so a policy
 * that covers the item itself is not repeated here. Each policy is named once for each property,
 * in the order the links were made, so the answer always shows what it rests on.
 */
export function possiblyCoveredBy({
  itemId,
  links,
  policiesInForce,
}: {
  readonly itemId: string;
  readonly links: readonly CoverLink[];
  readonly policiesInForce: ReadonlySet<string>;
}): readonly PossibleCover[] {
  const propertyIds = new Set(
    links
      .filter((link) => link.relationship === LOCATED_AT && link.fromRecordId === itemId)
      .map((link) => link.toRecordId),
  );
  const coveringTheItem = new Set(
    links
      .filter((link) => link.relationship === COVERS && link.toRecordId === itemId)
      .map((link) => link.fromRecordId),
  );
  const possible = new Map<string, PossibleCover>();
  for (const link of links) {
    const isPossible =
      link.relationship === COVERS &&
      propertyIds.has(link.toRecordId) &&
      policiesInForce.has(link.fromRecordId) &&
      !coveringTheItem.has(link.fromRecordId);
    if (!isPossible) continue;
    const cover = { policyId: link.fromRecordId, propertyId: link.toRecordId };
    possible.set(`${cover.policyId}:${cover.propertyId}`, cover);
  }
  return [...possible.values()];
}
