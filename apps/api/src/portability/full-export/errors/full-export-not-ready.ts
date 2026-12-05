import { DomainError } from '../../../platform/errors/domain-error.js';

/** The export is still being prepared, or did not finish, so there is nothing to download. */
export class FullExportNotReady extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'FULL_EXPORT_NOT_READY';
}
