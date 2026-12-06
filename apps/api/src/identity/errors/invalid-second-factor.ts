import { DomainError } from '../../platform/errors/domain-error.js';

/** The authenticator code or Recovery code given at sign-in was not right. */
export class InvalidSecondFactor extends DomainError {
  readonly kind = 'unauthenticated';
  readonly code = 'INVALID_SECOND_FACTOR';
}
