import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new Home & Living record is likely to be covered by (spec G80). */
export const HOME_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'property-covered-by-insurance',
    newTypeKeys: ['property'],
    relationship: 'covers',
    newRecordIs: 'to',
    candidateTypeKeys: ['insurance_policy'],
  },
];
