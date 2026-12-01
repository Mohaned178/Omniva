import { DomainError } from '../../../platform/errors/domain-error.js';

/** The verification link is not one Omniva sent this user, or it is too old to use. */
export class InvalidSenderLink extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'INVALID_SENDER_LINK';
}
