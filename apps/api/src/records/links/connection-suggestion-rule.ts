import type { ConnectionSuggestion, Relationship } from '@omniva/schemas';

/**
 * One rule that asks, when a record is created, whether it links to a likely record already
 * there (GLOSSARY.md, Connection suggestion). Rules are plain data a pack registers, so a new
 * one is a new entry and no existing rule or core code changes (CODING_STANDARDS §3).
 */
export interface ConnectionSuggestionRule {
  /** Names the rule to the user, who is told why it asks. Unique across packs. */
  readonly id: string;
  /** The Types of the record being created that the rule applies to. */
  readonly newTypeKeys: readonly string[];
  readonly relationship: Relationship;
  /** Which end of the Link the new record would be. */
  readonly newRecordIs: ConnectionSuggestion['newRecordIs'];
  /** The Types of the records already there that it may link to. */
  readonly candidateTypeKeys: readonly string[];
}
