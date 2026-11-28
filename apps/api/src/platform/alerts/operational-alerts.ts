import type { OperationalAlert } from './operational-alert.js';

/**
 * Raises alerts for Omniva's operators. Logged as errors for now; production readiness
 * (ticket 35) routes them to Sentry and the on-call channel. Also the DI token.
 */
export abstract class OperationalAlerts {
  abstract raise(alert: OperationalAlert): void;
}
