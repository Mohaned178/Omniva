import { DomainError } from '../../platform/errors/domain-error.js';

/** The Capture has already been sorted into a record, so sorting it again would make a second one. */
export class CaptureAlreadySorted extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'CAPTURE_ALREADY_SORTED';
}
