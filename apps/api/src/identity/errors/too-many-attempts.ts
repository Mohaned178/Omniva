import { DomainError } from '../../platform/errors/domain-error.js';

/** Too many attempts from one place in a short time. */
export class TooManyAttempts extends DomainError {
  readonly kind = 'too-many-requests';
  readonly code = 'TOO_MANY_ATTEMPTS';
}
