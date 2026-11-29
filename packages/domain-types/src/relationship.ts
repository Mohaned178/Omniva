/**
 * The named kinds of Link a user can make in the MVP (GLOSSARY.md, Relationship). A Link reads
 * "from <relationship> to": a policy `covers` a car.
 */
export const RELATIONSHIPS = [
  'attached_to',
  'costs',
  'covers',
  'maintains',
  'located_at',
  'replaces',
  'involves',
  'part_of',
  'related_to',
] as const;

export type Relationship = (typeof RELATIONSHIPS)[number];
