import { DomainError } from '../../platform/errors/domain-error.js';

/** The file is already attached to a record, or already waiting in a Capture. */
export class FileAlreadyInUse extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'FILE_ALREADY_IN_USE';
}
