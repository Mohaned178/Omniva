import { DomainError } from '../../platform/errors/domain-error.js';

/** The automatic change has been undone already; it is undone once. */
export class AutomaticChangeUndone extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'AUTOMATIC_CHANGE_UNDONE';
}
