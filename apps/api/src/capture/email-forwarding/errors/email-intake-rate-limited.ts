import { DomainError } from '../../../platform/errors/domain-error.js';

/** Too much email is arriving; the provider retries a refusal like this one later. */
export class EmailIntakeRateLimited extends DomainError {
  readonly kind = 'too-many-requests';
  readonly code = 'EMAIL_INTAKE_RATE_LIMITED';
}
