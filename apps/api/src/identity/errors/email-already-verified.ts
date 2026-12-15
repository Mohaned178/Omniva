import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * A genuine verification link was followed again after its address was verified. Only a genuine
 * link, which proves the sender holds the inbox, ever gets this answer, so it tells no one
 * whether an address they only know of has an account.
 */
export class EmailAlreadyVerified extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'EMAIL_ALREADY_VERIFIED';
}
