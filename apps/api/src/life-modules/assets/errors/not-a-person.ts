import { DomainError } from '../../../platform/errors/domain-error.js';

/** The record is not a Person, so it cannot be named as the one who did the work. */
export class NotAPerson extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'NOT_A_PERSON';
}
