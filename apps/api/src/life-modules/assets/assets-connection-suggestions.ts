import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new Assets & Possessions record is likely to be covered by or located at (spec G80). */
export const ASSETS_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'vehicle-covered-by-insurance',
    newTypeKeys: ['vehicle'],
    relationship: 'covers',
    newRecordIs: 'to',
    candidateTypeKeys: ['insurance_policy'],
  },
  {
    id: 'possession-located-at-property',
    newTypeKeys: ['appliance', 'electronics', 'furniture', 'valuable'],
    relationship: 'located_at',
    newRecordIs: 'from',
    candidateTypeKeys: ['property'],
  },
];
