import { DomainError } from '../../platform/errors/domain-error.js';

/** The upload held more or fewer bytes than it said, so the file was not stored. */
export class UploadIncomplete extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'UPLOAD_INCOMPLETE';
}
