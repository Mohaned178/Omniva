import { DomainError } from '../../platform/errors/domain-error.js';

/** The user has no passkey with that id. */
export class PasskeyNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'PASSKEY_NOT_FOUND';
}
