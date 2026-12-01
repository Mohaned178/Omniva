import { DomainError } from '../../platform/errors/domain-error.js';

/** The record is not in a state the change applies to, such as confirming what was never started. */
export class LifecycleChangeRefused extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'LIFECYCLE_CHANGE_REFUSED';
}
