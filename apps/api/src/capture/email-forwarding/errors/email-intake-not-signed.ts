import { DomainError } from '../../../platform/errors/domain-error.js';

/** A forwarded email that the mail provider did not sign, or signed too long ago. */
export class EmailIntakeNotSigned extends DomainError {
  readonly kind = 'unauthenticated';
  readonly code = 'EMAIL_INTAKE_NOT_SIGNED';
}
