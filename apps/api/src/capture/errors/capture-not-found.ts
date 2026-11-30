import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * No Capture with this id in the workspace. One in another workspace looks the same, so nobody
 * can learn which Captures exist (ADR 0009).
 */
export class CaptureNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'CAPTURE_NOT_FOUND';
}
