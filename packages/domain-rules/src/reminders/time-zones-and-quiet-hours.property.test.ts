import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import { calendarDateIn } from '../calendar/calendar-date-in.js';
import { dayNumberOf } from '../calendar/day-number.js';
import {
  isQuietAt,
  type NotificationTimes,
  type QuietHours,
} from '../notifications/is-quiet-at.js';
import { noticeToDeliver, URGENT_WITHIN_DAYS } from './notice-to-deliver.js';
import {
  outstandingDueNotices,
  type DatedKeyDate,
  type DueNotice,
} from './outstanding-due-notices.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MINUTES_PER_DAY = 24 * 60;
/** The worker checks every minute; checking every half hour is coarser, so harder to pass. */
const CHECK_EVERY_MS = 30 * MINUTE_MS;
/** Long enough for every night a user might keep, short enough to leave each day a window. */
const LONGEST_QUIET_HOURS_MINUTES = 16 * 60;
const MAX_DAYS_BEFORE = 20;

/**
 * Time zones with one fixed offset all year, so the oracle below can count their days with
 * plain arithmetic (POSIX "Etc" names invert the sign: Etc/GMT-9 is nine hours ahead of UTC).
 */
const FIXED_ZONES: Readonly<Record<string, number>> = {
  UTC: 0,
  'Etc/GMT-9': 9,
  'Etc/GMT-14': 14,
  'Etc/GMT+5': -5,
  'Etc/GMT+11': -11,
};
/** Zones that change their clocks, for moves where only "never twice, never at night" is asked. */
const ANY_ZONES = [
  ...Object.keys(FIXED_ZONES),
  'Europe/Berlin',
  'America/New_York',
  'Australia/Sydney',
];

/** An independent oracle: the local day in a fixed-offset zone, by UTC date arithmetic. */
function oracleDayIn(instant: number, zone: string): CalendarDate {
  const local = new Date(instant + (FIXED_ZONES[zone] ?? 0) * HOUR_MS);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
}
/** An independent oracle for quiet hours in a fixed-offset zone, by minutes since local midnight. */
function oracleIsQuiet(instant: number, zone: string, quiet: QuietHours | undefined): boolean {
  if (quiet === undefined) return false;
  const offsetMinutes = (FIXED_ZONES[zone] ?? 0) * 60;
  const minute =
    (((Math.floor(instant / MINUTE_MS) + offsetMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) %
    MINUTES_PER_DAY;
  return quiet.startsAt <= quiet.endsAt
    ? quiet.startsAt <= minute && minute < quiet.endsAt
    : minute >= quiet.startsAt || minute < quiet.endsAt;
}
const daysBetween = (a: CalendarDate, b: CalendarDate): number => dayNumberOf(b) - dayNumberOf(a);
const plusDays = ({ year, month, day }: CalendarDate, days: number): CalendarDate => {
  const moved = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS);
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
};

const quietHours: fc.Arbitrary<QuietHours | undefined> = fc.option(
  fc
    .record({
      startsAt: fc.integer({ min: 0, max: MINUTES_PER_DAY - 1 }),
      length: fc.integer({ min: 1, max: LONGEST_QUIET_HOURS_MINUTES }),
    })
    .map(({ startsAt, length }) => ({ startsAt, endsAt: (startsAt + length) % MINUTES_PER_DAY })),
  { nil: undefined },
);

const exactKeyDates: fc.Arbitrary<DatedKeyDate> = fc
  .integer({ min: 0, max: 365 })
  .map((offset) => ({
    precision: 'exact' as const,
    day: plusDays({ year: 2027, month: 1, day: 1 }, offset),
  }));

const rules = fc.uniqueArray(fc.integer({ min: 0, max: MAX_DAYS_BEFORE }), { maxLength: 6 });

interface Sent {
  readonly daysBefore: number;
  readonly at: number;
  readonly times: NotificationTimes;
}

/**
 * The worker over real time, as Omniva runs it: each check counts today in the user's current
 * time zone, delivers what is due to the app at once, and emails an urgent one only outside
 * quiet hours, keeping its notice until the email has gone so a later check sends it.
 */
function runChecks(
  keyDate: DatedKeyDate,
  daysBefore: readonly number[],
  checks: readonly { readonly at: number; readonly times: NotificationTimes }[],
) {
  const delivered = new Map<number, { readonly isUrgent: boolean; emailed: boolean }>();
  const emails: Sent[] = [];
  let schedule: readonly DueNotice[] = outstandingDueNotices({ keyDate, daysBefore });

  for (const { at, times } of checks) {
    const today = calendarDateIn(new Date(at), times.timeZone);
    const delivery = noticeToDeliver({ keyDate, notices: schedule, today });
    if (delivery === undefined) continue;
    const { notice, overtaken, isUrgent } = delivery;
    const recorded = delivered.get(notice.daysBefore) ?? { isUrgent, emailed: false };
    delivered.set(notice.daysBefore, recorded);
    const owesEmail = recorded.isUrgent && !recorded.emailed;
    const isQuiet = isQuietAt(new Date(at), times);
    if (owesEmail && !isQuiet) {
      recorded.emailed = true;
      emails.push({ daysBefore: notice.daysBefore, at, times });
    }
    const done = new Set(owesEmail && isQuiet ? overtaken : [notice, ...overtaken]);
    schedule = schedule.filter((candidate) => !done.has(candidate));
  }
  return { emails, delivered };
}

/** A check every half hour from well before the reminders until the day after the date. */
function checksAcross(keyDate: DatedKeyDate, timesAt: (at: number) => NotificationTimes) {
  const { year, month, day } = keyDate.day;
  const from = Date.UTC(year, month - 1, day) - (MAX_DAYS_BEFORE + 2) * DAY_MS;
  const to = Date.UTC(year, month - 1, day) + 2 * DAY_MS;
  const checks = [];
  for (let at = from; at <= to; at += CHECK_EVERY_MS) checks.push({ at, times: timesAt(at) });
  return checks;
}

describe('reminders in the user’s time zone, outside their quiet hours', () => {
  it('emails every urgent reminder exactly once, on its own day where the user is, never in quiet hours', () => {
    fc.assert(
      fc.property(
        exactKeyDates,
        rules,
        fc.constantFrom(...Object.keys(FIXED_ZONES)),
        quietHours,
        (keyDate, daysBefore, timeZone, quiet) => {
          const times = { timeZone, quietHours: quiet };
          const { emails } = runChecks(
            keyDate,
            daysBefore,
            checksAcross(keyDate, () => times),
          );

          const urgentRules = daysBefore
            .filter((days) => days <= URGENT_WITHIN_DAYS)
            .sort((a, b) => b - a);
          expect(emails.map(({ daysBefore: days }) => days)).toEqual(urgentRules);
          for (const email of emails) {
            expect(oracleIsQuiet(email.at, timeZone, quiet)).toBe(false);
            expect(daysBetween(oracleDayIn(email.at, timeZone), keyDate.day)).toBe(
              email.daysBefore,
            );
          }
        },
      ),
    );
  });

  it('never repeats a reminder or emails at night, however often the user moves between time zones', () => {
    fc.assert(
      fc.property(
        exactKeyDates,
        rules,
        fc.array(fc.record({ zone: fc.constantFrom(...ANY_ZONES), quiet: quietHours }), {
          minLength: 1,
          maxLength: 12,
        }),
        fc.integer({ min: 1, max: 4 * 24 }),
        (keyDate, daysBefore, stays, hoursPerStay) => {
          const timesAt = (at: number): NotificationTimes => {
            const stay = stays[Math.floor(at / (hoursPerStay * HOUR_MS)) % stays.length];
            return { timeZone: stay?.zone ?? 'UTC', quietHours: stay?.quiet };
          };
          const { emails, delivered } = runChecks(
            keyDate,
            daysBefore,
            checksAcross(keyDate, timesAt),
          );

          const emailed = emails.map(({ daysBefore: days }) => days);
          expect(new Set(emailed).size).toBe(emailed.length);
          expect([...delivered.keys()].every((days) => daysBefore.includes(days))).toBe(true);
          for (const email of emails) {
            const { timeZone, quietHours: quiet } = email.times;
            if (timeZone in FIXED_ZONES)
              expect(oracleIsQuiet(email.at, timeZone, quiet)).toBe(false);
            const today = calendarDateIn(new Date(email.at), email.times.timeZone);
            // Never early by the user's clock, and never once the date has passed for them.
            expect(daysBetween(today, keyDate.day)).toBeLessThanOrEqual(email.daysBefore);
            expect(daysBetween(today, keyDate.day)).toBeGreaterThanOrEqual(0);
          }
        },
      ),
    );
  });
});
