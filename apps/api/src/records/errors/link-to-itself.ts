import { DomainError } from '../../platform/errors/domain-error.js';

/** A record cannot be linked to itself. */
export class LinkToItself extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'LINK_TO_ITSELF';
}
