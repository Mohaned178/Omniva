import { DomainError } from '../../../platform/errors/domain-error.js';

/**
 * No suggestion with this id for the Capture. One in another workspace looks the same, so
 * nobody can learn which suggestions exist (ADR 0009).
 */
export class CaptureSuggestionNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'CAPTURE_SUGGESTION_NOT_FOUND';
}
