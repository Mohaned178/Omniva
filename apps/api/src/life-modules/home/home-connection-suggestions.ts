import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new Home record is likely to be covered by, or to be paid for (spec G80). */
export const HOME_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'property-covered-by-insurance',
    newTypeKeys: ['property'],
    relationship: 'covers',
    newRecordIs: 'to',
    candidateTypeKeys: ['insurance_policy'],
  },
  {
    id: 'rent-or-mortgage-costs-property',
    newTypeKeys: ['rent_or_mortgage'],
    relationship: 'costs',
    newRecordIs: 'from',
    candidateTypeKeys: ['property'],
  },
  {
    id: 'utility-costs-property',
    newTypeKeys: ['utility'],
    relationship: 'costs',
    newRecordIs: 'from',
    candidateTypeKeys: ['property'],
  },
];
