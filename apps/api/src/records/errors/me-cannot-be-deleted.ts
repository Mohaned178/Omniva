import { DomainError } from '../../platform/errors/domain-error.js';

/** Me represents a member in their workspace, so it stays as long as they do. */
export class MeCannotBeDeleted extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'ME_CANNOT_BE_DELETED';
}
