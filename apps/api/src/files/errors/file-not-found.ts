import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * No file with this id in the workspace. A file in another workspace looks the same, so nobody
 * can learn which files exist (ADR 0009).
 */
export class FileNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'FILE_NOT_FOUND';
}
