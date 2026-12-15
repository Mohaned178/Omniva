import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * Another Type of the workspace, or a built-in one, already has this name, ignoring case.
 * Two Types with one name would look the same in every menu and list (story 31).
 */
export class TypeNameTaken extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'TYPE_NAME_TAKEN';
}
