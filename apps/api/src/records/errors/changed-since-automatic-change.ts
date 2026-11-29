import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * The record no longer shows what an automatic change left, because the user has changed it
 * since; undoing the change now would overwrite their own change, so it is refused.
 */
export class ChangedSinceAutomaticChange extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'CHANGED_SINCE_AUTOMATIC_CHANGE';
}
