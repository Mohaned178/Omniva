import { DomainError } from '../../platform/errors/domain-error.js';

/** Two-factor sign-in is not on, or no app is waiting to be confirmed. */
export class TwoFactorNotOn extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'TWO_FACTOR_NOT_ON';
}
