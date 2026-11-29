import type { ConnectionSuggestionRule } from '../../records/links/connection-suggestion-rule.js';

/** What a new Document is likely to be attached to (spec G80). */
export const DOCUMENTS_CONNECTION_SUGGESTIONS: readonly ConnectionSuggestionRule[] = [
  {
    id: 'document-attached-to-item',
    newTypeKeys: ['receipt_or_invoice', 'warranty_document'],
    relationship: 'attached_to',
    newRecordIs: 'from',
    candidateTypeKeys: ['vehicle', 'appliance', 'electronics', 'furniture', 'valuable', 'property'],
  },
];
