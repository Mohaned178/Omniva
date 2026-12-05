import { DomainError } from '../../../platform/errors/domain-error.js';

/** No full export with this id in the workspace. */
export class FullExportNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'FULL_EXPORT_NOT_FOUND';
}
