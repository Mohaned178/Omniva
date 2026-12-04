import { DomainError } from '../../platform/errors/domain-error.js';

/** The record is not a Trip, so the Trip checks do not apply to it. */
export class NotATrip extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'NOT_A_TRIP';
}
