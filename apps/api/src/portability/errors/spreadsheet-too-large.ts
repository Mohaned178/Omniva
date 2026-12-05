import { DomainError } from '../../platform/errors/domain-error.js';

/** The spreadsheet holds more than one import reads, in bytes, rows or columns. */
export class SpreadsheetTooLarge extends DomainError {
  readonly kind = 'too-large';
  readonly code = 'SPREADSHEET_TOO_LARGE';
}
