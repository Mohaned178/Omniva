import { DomainError } from '../../platform/errors/domain-error.js';

/** The body was not sent as the spreadsheet's raw bytes. */
export class SpreadsheetNotRawBytes extends DomainError {
  readonly kind = 'unsupported-media-type';
  readonly code = 'SPREADSHEET_NOT_RAW_BYTES';
}
