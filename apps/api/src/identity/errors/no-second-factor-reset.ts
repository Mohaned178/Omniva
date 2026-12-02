import { DomainError } from '../../platform/errors/domain-error.js';

/** No Second-factor reset is under way to cancel. */
export class NoSecondFactorReset extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'NO_SECOND_FACTOR_RESET';
}
