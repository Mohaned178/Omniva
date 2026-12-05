import { DomainError } from '../../platform/errors/domain-error.js';

/** The file is not a spreadsheet of the kind it was sent as, or holds nothing to import. */
export class UnreadableSpreadsheet extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'UNREADABLE_SPREADSHEET';
}
