import { z } from 'zod';
import { CurrencyCodeSchema } from '../money/currency-code.js';

/** A time on a 24-hour clock, such as "07:00" or "22:30". */
export const TimeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'A time of day from 00:00 to 23:59')
  .meta({ id: 'TimeOfDay', example: '22:00' });
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
/**
 * The longest quiet hours may last. Every day keeps at least eight hours to notify in, so a
 * reminder held overnight goes out before its day ends (the exactly-once property tests run
 * the worker against nights this long).
 */
const LONGEST_QUIET_HOURS_MINUTES = 16 * MINUTES_PER_HOUR;

/** Minutes from one time of day to the next time it comes round. */
function minutesBetween(from: TimeOfDay, to: TimeOfDay): number {
  const minutes = (time: TimeOfDay) => {
    const [hours = 0, rest = 0] = time.split(':').map(Number);
    return hours * MINUTES_PER_HOUR + rest;
  };
  return (minutes(to) - minutes(from) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** Whether the platform knows the IANA time zone, such as "Europe/Berlin". */
export function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Where in the world the user is (GLOSSARY.md, Time zone), as an IANA name. */
export const TimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isKnownTimeZone, 'A time zone such as Europe/Berlin')
  .meta({ id: 'TimeZone', example: 'Europe/Berlin' });

/**
 * The hours of each night when Omniva notifies no one (GLOSSARY.md, Quiet hours), in the
 * user's time zone: from `startsAt` up to `endsAt`, across midnight when it starts later.
 */
export const QuietHoursSchema = z
  .object({ startsAt: TimeOfDaySchema, endsAt: TimeOfDaySchema })
  .refine(({ startsAt, endsAt }) => startsAt !== endsAt, {
    path: ['endsAt'],
    error: 'Quiet hours must end at another time than they start',
  })
  .refine(
    ({ startsAt, endsAt }) => minutesBetween(startsAt, endsAt) <= LONGEST_QUIET_HOURS_MINUTES,
    {
      path: ['endsAt'],
      error: 'Quiet hours may last sixteen hours at most',
    },
  )
  .meta({ id: 'QuietHours' });
export type QuietHours = z.infer<typeof QuietHoursSchema>;

/** When the workspace's members are notified (spec D41, D50). */
export const WorkspaceSettingsSchema = z
  .object({
    timeZone: TimeZoneSchema.nullable().describe(
      'Null until the user chooses one; until then days are counted in UTC',
    ),
    quietHours: QuietHoursSchema.nullable().describe('Null when the user keeps no quiet hours'),
    mainCurrency: CurrencyCodeSchema.nullable().describe(
      'The currency totals are shown in; null until the user chooses one, and nothing is converted until then',
    ),
  })
  .meta({ id: 'WorkspaceSettings' });
export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>;

/**
 * The settings the user chooses. A time zone, once chosen, stays one; the main currency is left
 * as it is when the request does not name one.
 */
export const UpdateWorkspaceSettingsRequestSchema = z
  .object({
    timeZone: TimeZoneSchema,
    quietHours: QuietHoursSchema.nullable(),
    mainCurrency: CurrencyCodeSchema.optional(),
  })
  .meta({ id: 'UpdateWorkspaceSettingsRequest' });
export type UpdateWorkspaceSettingsRequest = z.infer<typeof UpdateWorkspaceSettingsRequestSchema>;
