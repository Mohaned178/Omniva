import { z } from 'zod';

/** What a feed entry says: nothing of the record, or the record's own title. */
export const CalendarFeedTitlesSchema = z
  .enum(['minimal', 'full'])
  .meta({ id: 'CalendarFeedTitles', example: 'minimal' });
export type CalendarFeedTitles = z.infer<typeof CalendarFeedTitlesSchema>;

/** The calendar feed as the workspace's owner sees it (spec L138). */
export const CalendarFeedSettingsSchema = z
  .object({
    isOn: z.boolean(),
    titles: CalendarFeedTitlesSchema,
    /** The secret link for the calendar app; null while the feed is off. */
    url: z.url().nullable(),
    /** In plain language, what leaves Omniva when the feed is on. */
    notice: z.string(),
  })
  .meta({ id: 'CalendarFeedSettings' });
export type CalendarFeedSettings = z.infer<typeof CalendarFeedSettingsSchema>;

/** Turns the feed on or off and chooses its titles; turning it on makes the secret link. */
export const UpdateCalendarFeedRequestSchema = z
  .object({ isOn: z.boolean(), titles: CalendarFeedTitlesSchema })
  .meta({ id: 'UpdateCalendarFeedRequest' });
export type UpdateCalendarFeedRequest = z.infer<typeof UpdateCalendarFeedRequestSchema>;

/** The secret in a feed's link: random, so it cannot be guessed. */
export const CalendarFeedTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/)
  .meta({ id: 'CalendarFeedToken' });
