/** A stored Link as the cover rules read it: the two records and the Relationship between them. */
export interface CoverLink {
  readonly fromRecordId: string;
  readonly toRecordId: string;
  readonly relationship: string;
}

/** The Relationship of a policy to what it protects (GLOSSARY.md, Relationship). */
export const COVERS = 'covers';

/** The Relationship of an item to the property it is in. */
export const LOCATED_AT = 'located_at';
