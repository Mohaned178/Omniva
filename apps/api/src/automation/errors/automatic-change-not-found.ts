import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * No automatic change with this id in the workspace. One in another workspace looks the same,
 * so nobody can learn which exist (ADR 0009).
 */
export class AutomaticChangeNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'AUTOMATIC_CHANGE_NOT_FOUND';
}
