import { DomainError } from '../../platform/errors/domain-error.js';

/** The authenticator app's code did not confirm the app. */
export class InvalidCode extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'INVALID_CODE';
}
