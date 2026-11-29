import { DomainError } from '../../platform/errors/domain-error.js';

/** Only images and PDFs have previews; the file is some other kind. */
export class FileNotPreviewable extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'FILE_NOT_PREVIEWABLE';
}
