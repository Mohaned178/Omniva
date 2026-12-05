import { DomainError } from '../../platform/errors/domain-error.js';

/** No row of the file can be imported, so there is no batch to make. */
export class NothingToImport extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'NOTHING_TO_IMPORT';
}
