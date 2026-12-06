import { DomainError } from '../../../platform/errors/domain-error.js';

/** The user has asked for too many verification emails lately: they go to addresses of their choosing. */
export class TooManySenderRequests extends DomainError {
  readonly kind = 'too-many-requests';
  readonly code = 'TOO_MANY_SENDER_REQUESTS';
}
