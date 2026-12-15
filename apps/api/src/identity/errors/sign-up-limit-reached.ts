import { DomainError } from '../../platform/errors/domain-error.js';

/** No more accounts may be made today: this internet address's share, or the site's, is used up. */
export class SignUpLimitReached extends DomainError {
  readonly kind = 'too-many-requests';
  readonly code = 'SIGN_UP_LIMIT_REACHED';
}
