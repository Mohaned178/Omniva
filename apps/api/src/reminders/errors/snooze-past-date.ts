import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * A snooze may end on the date it is about, never after it: a reminder is never hidden past its
 * date (spec D57).
 */
export class SnoozePastDate extends DomainError {
  readonly kind = 'invalid-input';
  readonly code = 'SNOOZE_PAST_DATE';
}
