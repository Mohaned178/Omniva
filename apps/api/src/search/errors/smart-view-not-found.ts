import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * No smart view of the member with this id in the workspace. Another member's, or one in
 * another workspace, looks the same, so nobody can learn which exist (ADR 0009).
 */
export class SmartViewNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'SMART_VIEW_NOT_FOUND';
}
