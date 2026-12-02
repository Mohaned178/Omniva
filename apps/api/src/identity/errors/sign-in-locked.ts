import { DomainError } from '../../platform/errors/domain-error.js';

/** Sign-in to the address is paused after repeated wrong passwords or Second factors (GLOSSARY.md, Sign-in lockout). */
export class SignInLocked extends DomainError {
  readonly kind = 'too-many-requests';
  readonly code = 'SIGN_IN_LOCKED';
}
