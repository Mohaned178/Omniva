import { DomainError } from '../../platform/errors/domain-error.js';

/** The import names a Type the workspace does not have. */
export class UnknownImportType extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'UNKNOWN_TYPE';
}
