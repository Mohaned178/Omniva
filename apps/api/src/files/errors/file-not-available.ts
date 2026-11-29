import { DomainError } from '../../platform/errors/domain-error.js';

/** The file is still being scanned, or the scan found malware: nobody can open it. */
export class FileNotAvailable extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'FILE_NOT_AVAILABLE';
}
