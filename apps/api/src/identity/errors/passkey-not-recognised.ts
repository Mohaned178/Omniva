import { DomainError } from '../../platform/errors/domain-error.js';

/** The passkey is not one of an account's, or its answer is not genuine. */
export class PasskeyNotRecognised extends DomainError {
  readonly kind = 'unauthenticated';
  readonly code = 'PASSKEY_NOT_RECOGNISED';
}
