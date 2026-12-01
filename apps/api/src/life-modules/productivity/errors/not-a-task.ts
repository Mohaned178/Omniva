import { DomainError } from '../../../platform/errors/domain-error.js';

/** Done and open are a Task's lifecycle; no other record has them to change. */
export class NotATask extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'NOT_A_TASK';
}
