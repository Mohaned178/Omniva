import { DomainError } from '../../../platform/errors/domain-error.js';

/** No such sender among the user's own; another user's looks the same (ADR 0009). */
export class SenderNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'FORWARDING_SENDER_NOT_FOUND';
}
