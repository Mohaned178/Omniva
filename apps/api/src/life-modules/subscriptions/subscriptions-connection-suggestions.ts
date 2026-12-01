import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a policy may protect that is neither a vehicle nor a property, which have rules of their own. */
const COVERED_ITEM_TYPE_KEYS = ['electronics', 'appliance', 'furniture', 'valuable'] as const;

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
    id: 'insurance-covers-item',
    newTypeKeys: ['insurance_policy'],
    relationship: 'covers',
    newRecordIs: 'from',
    candidateTypeKeys: COVERED_ITEM_TYPE_KEYS,
  },
  // A policy covers people too, the user included: Me is a Person like any other (spec H3 106).
  {
    id: 'insurance-covers-person',
    newTypeKeys: ['insurance_policy'],
    relationship: 'covers',
    newRecordIs: 'from',
    candidateTypeKeys: ['person'],
  },
  {
    id: 'person-covered-by-insurance',
    newTypeKeys: ['person'],
    relationship: 'covers',
    newRecordIs: 'to',
    candidateTypeKeys: ['insurance_policy'],
  },
  {
    id: 'service-contract-maintains-item',
    newTypeKeys: ['service_contract'],
    relationship: 'maintains',
    newRecordIs: 'from',
    candidateTypeKeys: ['vehicle', 'appliance', 'electronics', 'property'],
  },
];
