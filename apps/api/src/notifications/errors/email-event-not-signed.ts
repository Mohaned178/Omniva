import { DomainError } from '../../platform/errors/domain-error.js';

/** An email event that does not carry the mail provider's valid, recent signature. */
export class EmailEventNotSigned extends DomainError {
  readonly kind = 'unauthenticated';
  readonly code = 'EMAIL_EVENT_NOT_SIGNED';
}
