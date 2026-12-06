import { DomainError } from '../../../platform/errors/domain-error.js';

/** No feed has this link: it never existed, or the user turned the feed off or replaced it. */
export class CalendarFeedNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'CALENDAR_FEED_NOT_FOUND';
}
