import { DomainError } from '../../platform/errors/domain-error.js';

/** Me represents a member in their workspace, so it stays in use. */
export class MeCannotBeArchived extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'ME_CANNOT_BE_ARCHIVED';
}
