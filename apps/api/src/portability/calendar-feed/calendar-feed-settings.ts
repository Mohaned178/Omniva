import { Injectable } from '@nestjs/common';
import type { CalendarFeedSettings, UpdateCalendarFeedRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { AppConfig } from '../../platform/config/app-config.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { CALENDAR_FEED_NOTICE } from './calendar-feed-notice.js';
import { calendarFeedUrlOf, newCalendarFeedToken } from './calendar-feed-link.js';
import { CalendarFeedOff } from './errors/calendar-feed-off.js';

interface StoredFeed {
  readonly token: string;
  readonly showsFullTitles: boolean;
}

/**
 * How a workspace's Calendar feed is set up (GLOSSARY.md): off until the user turns it on, its
 * link secret and replaceable. Turning it off deletes the link, so it stops working at once.
 */
@Injectable()
export class CalendarFeedSettingsStore {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}

  async read(access: WorkspaceAccess): Promise<CalendarFeedSettings> {
    const feed = await this.database.$scopedTransaction(access, (transaction) =>
      this.stored(transaction, access.workspaceId),
    );
    return this.viewOf(feed);
  }

  /** Turns the feed on or off and chooses its titles; the link stays while it stays on. */
  async update(
    access: WorkspaceAccess,
    { isOn, titles }: UpdateCalendarFeedRequest,
  ): Promise<CalendarFeedSettings> {
    const showsFullTitles = titles === 'full';
    const feed = await this.database.$scopedTransaction(access, async (transaction) => {
      const { workspaceId } = access;
      if (!isOn) {
        await transaction.calendarFeed.deleteMany({ where: { workspaceId } });
        return undefined;
      }
      return transaction.calendarFeed.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          token: newCalendarFeedToken(),
          showsFullTitles,
          createdAt: this.clock.now(),
        },
        update: { showsFullTitles },
        select: { token: true, showsFullTitles: true },
      });
    });
    return this.viewOf(feed ?? undefined, titles);
  }

  /** A new link; the old one stops working at once. */
  async replaceLink(access: WorkspaceAccess): Promise<CalendarFeedSettings> {
    const feed = await this.database.$scopedTransaction(access, async (transaction) => {
      const current = await this.stored(transaction, access.workspaceId);
      if (current === undefined) throw new CalendarFeedOff('The calendar feed is off.');
      return transaction.calendarFeed.update({
        where: { workspaceId: access.workspaceId },
        data: { token: newCalendarFeedToken(), createdAt: this.clock.now() },
        select: { token: true, showsFullTitles: true },
      });
    });
    return this.viewOf(feed);
  }

  private async stored(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<StoredFeed | undefined> {
    const feed = await transaction.calendarFeed.findUnique({
      where: { workspaceId },
      select: { token: true, showsFullTitles: true },
    });
    return feed ?? undefined;
  }

  private viewOf(
    feed: StoredFeed | undefined,
    titlesWhenOff: CalendarFeedSettings['titles'] = 'minimal',
  ): CalendarFeedSettings {
    return {
      isOn: feed !== undefined,
      titles: feed === undefined ? titlesWhenOff : feed.showsFullTitles ? 'full' : 'minimal',
      url: feed === undefined ? null : calendarFeedUrlOf(this.config.apiPublicUrl, feed.token),
      notice: CALENDAR_FEED_NOTICE,
    };
  }
}
