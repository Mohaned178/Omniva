import { DomainError } from '../../platform/errors/domain-error.js';

/** The mapping names a column the file does not have or a field the Type does not have. */
export class InvalidImportMapping extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'INVALID_IMPORT_MAPPING';
}
