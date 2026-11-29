import { DomainError } from '../../platform/errors/domain-error.js';

/** The file is bigger than the plan allows. */
export class FileTooLarge extends DomainError {
  readonly kind = 'too-large';
  readonly code = 'FILE_TOO_LARGE';
}
