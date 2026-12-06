import { DomainError } from '../../platform/errors/domain-error.js';

/** The password, or the Second factor, given to allow a sensitive change was not right. */
export class ReauthenticationFailed extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'REAUTHENTICATION_FAILED';
}
