import { DomainError } from '../../platform/errors/domain-error.js';

/** The batch was undone already. */
export class ImportBatchUndone extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'IMPORT_BATCH_UNDONE';
}
