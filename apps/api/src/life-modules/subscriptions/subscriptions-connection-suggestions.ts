import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new Subscriptions & Services record is likely to cover or maintain (spec G80). */
export const SUBSCRIPTIONS_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'insurance-covers-vehicle',
    newTypeKeys: ['insurance_policy'],
    relationship: 'covers',
    newRecordIs: 'from',
    candidateTypeKeys: ['vehicle'],
  },
  {
    id: 'insurance-covers-property',
    newTypeKeys: ['insurance_policy'],
    relationship: 'covers',
    newRecordIs: 'from',
    candidateTypeKeys: ['property'],
  },
  {
    id: 'service-contract-maintains-item',
    newTypeKeys: ['service_contract'],
    relationship: 'maintains',
    newRecordIs: 'from',
    candidateTypeKeys: ['vehicle', 'appliance', 'electronics', 'property'],
  },
];
