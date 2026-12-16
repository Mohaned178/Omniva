import { DomainError } from '../../../platform/errors/domain-error.js';

/** This server has no domain to receive forwarded email at, so forwarding is off (ADR 0023). */
export class EmailForwardingOff extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'EMAIL_FORWARDING_OFF';
}
