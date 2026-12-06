import { DomainError } from '../../platform/errors/domain-error.js';

/** A file link that has expired, or was altered or made for another file. */
export class FileLinkRefused extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'FILE_LINK_REFUSED';
}
