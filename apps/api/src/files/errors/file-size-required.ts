import { DomainError } from '../../platform/errors/domain-error.js';

/** The upload did not say how many bytes it holds, so its size cannot be checked up front. */
export class FileSizeRequired extends DomainError {
  readonly kind = 'length-required';
  readonly code = 'FILE_SIZE_REQUIRED';
}
