import { DomainError } from '../../platform/errors/domain-error.js';

/** No such import batch in the workspace; one in another workspace looks the same (ADR 0009). */
export class ImportBatchNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'IMPORT_BATCH_NOT_FOUND';
}
