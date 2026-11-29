import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * The upload's body was not sent as the file's raw bytes (`application/octet-stream`), so it may
 * already have been read as JSON or a form and cannot be stored as it was.
 */
export class UploadNotRawBytes extends DomainError {
  readonly kind = 'unsupported-media-type';
  readonly code = 'UPLOAD_NOT_RAW_BYTES';
}
