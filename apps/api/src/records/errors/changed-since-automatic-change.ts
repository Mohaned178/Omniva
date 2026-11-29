import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * The record no longer shows what an automatic change left: the user has changed it since, or
 * a later automatic change has. Undoing it now would overwrite that later change, so it is
 * refused; the later change is undone first.
 */
export class ChangedSinceAutomaticChange extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'CHANGED_SINCE_AUTOMATIC_CHANGE';
}
