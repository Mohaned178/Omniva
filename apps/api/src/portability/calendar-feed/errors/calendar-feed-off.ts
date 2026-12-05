import { DomainError } from '../../../platform/errors/domain-error.js';

/** The feed is off, so there is no link to replace. */
export class CalendarFeedOff extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'CALENDAR_FEED_OFF';
}
