import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * The file cannot be the record's Cover photo: it is not an available image attached to the
 * record. A file that does not exist, or is in another workspace, looks the same, so nobody can
 * learn which files exist (ADR 0009).
 */
export class CoverFileRefused extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'COVER_FILE_REFUSED';
}
