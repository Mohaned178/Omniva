import { DomainError } from '../../platform/errors/domain-error.js';

/** Two-factor sign-in is on already; it is turned off before setting up another app. */
export class TwoFactorAlreadyOn extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'TWO_FACTOR_ALREADY_ON';
}
