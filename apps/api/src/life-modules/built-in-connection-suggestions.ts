import { ASSETS_CONNECTION_SUGGESTIONS } from './assets/assets-connection-suggestions.js';
import { DOCUMENTS_CONNECTION_SUGGESTIONS } from './documents/documents-connection-suggestions.js';
import { FINANCE_CONNECTION_SUGGESTIONS } from './finance/finance-connection-suggestions.js';
import { HOME_CONNECTION_SUGGESTIONS } from './home/home-connection-suggestions.js';
import { SUBSCRIPTIONS_CONNECTION_SUGGESTIONS } from './subscriptions/subscriptions-connection-suggestions.js';

/** The connection suggestion rules each pack brings for the records created in it (spec G80). */
export const BUILT_IN_CONNECTION_SUGGESTIONS = [
  ...ASSETS_CONNECTION_SUGGESTIONS,
  ...DOCUMENTS_CONNECTION_SUGGESTIONS,
  ...FINANCE_CONNECTION_SUGGESTIONS,
  ...HOME_CONNECTION_SUGGESTIONS,
  ...SUBSCRIPTIONS_CONNECTION_SUGGESTIONS,
];
