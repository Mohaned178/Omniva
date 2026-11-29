import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new cost in Finance is likely to be a cost of (spec G80). */
export const FINANCE_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'cost-costs-item',
    newTypeKeys: ['cost'],
    relationship: 'costs',
    newRecordIs: 'from',
    candidateTypeKeys: ['vehicle', 'appliance', 'electronics', 'property'],
  },
];
