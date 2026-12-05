import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { addCalendarDays, calendarDateOf, icalendarFeed, isoDayOf } from '@omniva/domain-rules';
import { CalendarFeedTokenSchema, type CalendarEntry } from '@omniva/schemas';
import { WorkspaceCalendar } from '../../overview/calendar.js';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { CalendarFeedNotFound } from './errors/calendar-feed-not-found.js';

/** How far back the feed reaches, so a calendar app still shows what just passed. */
const FEED_DAYS_BEHIND = 30;
/** How far ahead: with the days behind, within the longest range the calendar answers. */
const FEED_DAYS_AHEAD = 370;
const FEED_NAME = 'Omniva';
const MINIMAL_EVENT_TITLE = 'Event';
const MINIMAL_KEY_DATE_TITLE = 'Important date';

/**
 * The Calendar feed as a calendar app reads it (spec L138): the workspace's Key dates and
 * Events, found by the secret in the link alone. It reads the workspace's calendar afresh each
 * time, so a record put away or changed is changed here, and nothing is kept that could
 * outlive a deletion (ADR 0004).
 */
@Injectable()
export class PublishedCalendarFeed {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly calendar: WorkspaceCalendar,
    private readonly clock: Clock,
  ) {}

  /** The feed's text; a link that was never made, or has been turned off or replaced, has none. */
  async textOf(token: string): Promise<string> {
    if (!CalendarFeedTokenSchema.safeParse(token).success) throw notFound();
    const feed = await this.database.$scopedTransaction({ task: 'calendar-feed.find' }, (tx) =>
      tx.calendarFeed.findUnique({
        where: { token },
        select: { workspaceId: true, showsFullTitles: true },
      }),
    );
    if (feed === null) throw notFound();

    const now = this.clock.now();
    const today = calendarDateOf(now);
    const { entries } = await this.database.$scopedTransaction(
      { workspaceId: feed.workspaceId },
      (transaction) =>
        this.calendar.betweenIn(transaction, feed.workspaceId, {
          from: isoDayOf(addCalendarDays(today, -FEED_DAYS_BEHIND)),
          to: isoDayOf(addCalendarDays(today, FEED_DAYS_AHEAD)),
        }),
    );
    return icalendarFeed({
      name: FEED_NAME,
      stampedAt: now.toISOString(),
      entries: entries
        // A month-only date has no day to put on a calendar; saying one would claim more than
        // the user knows (spec D42).
        .filter(({ precision }) => precision === 'exact')
        .map((entry) => ({
          uid: uidOf(entry),
          summary: summaryOf(entry, feed.showsFullTitles),
          date: entry.date,
          ...(entry.startsAt !== null && { startsAt: entry.startsAt }),
        })),
    });
  }
}

function summaryOf(entry: CalendarEntry, showsFullTitles: boolean): string {
  if (showsFullTitles) return entry.recordTitle;
  return entry.kind === 'event' ? MINIMAL_EVENT_TITLE : MINIMAL_KEY_DATE_TITLE;
}

/**
 * The same for the same date of the same record, so a calendar app updates an entry rather than
 * adding another, and a hash, so the id says nothing of what the date is.
 */
function uidOf({ recordId, fieldKey, date }: CalendarEntry): string {
  const hash = createHash('sha256').update(`${recordId}\n${fieldKey}\n${date}`).digest('hex');
  return `${hash.slice(0, 32)}@omniva`;
}

function notFound(): CalendarFeedNotFound {
  return new CalendarFeedNotFound('No calendar feed has this link.');
}
