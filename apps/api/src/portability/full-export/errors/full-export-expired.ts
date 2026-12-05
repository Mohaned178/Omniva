import { DomainError } from '../../../platform/errors/domain-error.js';

/** The export's time to be downloaded has passed; the user asks for a new one. */
export class FullExportExpired extends DomainError {
  readonly kind = 'gone';
  readonly code = 'FULL_EXPORT_EXPIRED';
}
