import { DomainError } from '../../platform/errors/domain-error.js';

/** Records meant to be taken away have been changed, linked or given a file since they were made. */
export class RecordsChangedSince extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'RECORDS_CHANGED_SINCE';
}
