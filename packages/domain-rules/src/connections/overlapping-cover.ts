import { COVERS, type CoverLink } from './cover-link.js';

/**
 * The policies in force that each cover the item itself, when there are two or more: the user may
 * be paying twice (GLOSSARY.md, Inferred connection). Only direct cover counts; cover that is
 * merely possible through a property is a question to check, not an overlap. Each policy is named
 * once, in the order the links were made.
 */
export function overlappingCover({
  itemId,
  links,
  policiesInForce,
}: {
  readonly itemId: string;
  readonly links: readonly CoverLink[];
  readonly policiesInForce: ReadonlySet<string>;
}): readonly string[] {
  const covering = new Set(
    links
      .filter(
        (link) =>
          link.relationship === COVERS &&
          link.toRecordId === itemId &&
          policiesInForce.has(link.fromRecordId),
      )
      .map((link) => link.fromRecordId),
  );
  return covering.size >= 2 ? [...covering] : [];
}
