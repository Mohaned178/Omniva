import { DomainError } from '../../platform/errors/domain-error.js';

/** A step of sign-in came before the password was given, or after it expired. */
export class SignInNotStarted extends DomainError {
  readonly kind = 'unauthenticated';
  readonly code = 'SIGN_IN_NOT_STARTED';
}
