import type { OperationalAlert } from './operational-alert.js';

/**
 * Raises alerts for Omniva's operators. Logged as errors, which reach Sentry's EU region in a
 * deployment, where alert rules notify the operators. Also the DI token.
 */
export abstract class OperationalAlerts {
  abstract raise(alert: OperationalAlert): void;
}
