import { DomainError } from '../../platform/errors/domain-error.js';

/** A reset link is not genuine, was used already or has expired. */
export class InvalidResetLink extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'INVALID_RESET_LINK';
}
