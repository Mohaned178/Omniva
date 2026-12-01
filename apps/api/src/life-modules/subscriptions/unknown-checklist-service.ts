import { DomainError } from '../../platform/errors/domain-error.js';

/** The service asked for is not on the checklist under that category. */
export class UnknownChecklistService extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'UNKNOWN_CHECKLIST_SERVICE';
}
