import { z } from 'zod';
import { LinkedRecordSchema } from './link.js';
import { RelationshipSchema } from './relationship.js';
import { TypeKeySchema } from './type-key.js';

/** The Type of the record being created, to find its connection suggestions. */
export const ConnectionSuggestionsQuerySchema = z
  .object({ typeKey: TypeKeySchema })
  .meta({ id: 'ConnectionSuggestionsQuery' });
export type ConnectionSuggestionsQuery = z.infer<typeof ConnectionSuggestionsQuerySchema>;

/**
 * One rule's question for a record about to be created (GLOSSARY.md, Connection suggestion):
 * its records the new one may link to. `ruleId` names the rule, so the user can be told why it
 * asks. `newRecordIs` says which end of the Link the new record would be: `from` when it covers
 * or attaches to a candidate, `to` when a candidate does so to it.
 */
export const ConnectionSuggestionSchema = z
  .object({
    ruleId: z.string(),
    relationship: RelationshipSchema,
    newRecordIs: z.enum(['from', 'to']),
    candidates: z.array(LinkedRecordSchema).min(1),
  })
  .meta({ id: 'ConnectionSuggestion' });
export type ConnectionSuggestion = z.infer<typeof ConnectionSuggestionSchema>;

export const ConnectionSuggestionListSchema = z
  .object({ suggestions: z.array(ConnectionSuggestionSchema) })
  .meta({ id: 'ConnectionSuggestionList' });
export type ConnectionSuggestionList = z.infer<typeof ConnectionSuggestionListSchema>;
