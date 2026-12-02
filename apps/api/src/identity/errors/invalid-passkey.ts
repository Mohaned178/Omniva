import { DomainError } from '../../platform/errors/domain-error.js';

/** A new passkey's answer could not be verified for this site. */
export class InvalidPasskey extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'INVALID_PASSKEY';
}
