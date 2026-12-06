import type { CalendarDate } from '@omniva/domain-types';
import { describe, expect, it } from 'vitest';
import type { NotificationTimes } from '../notifications/is-quiet-at.js';
import { isLateReminder } from './is-late-reminder.js';

const day = (iso: string): CalendarDate => {
  const [year, month, dayOfMonth] = iso.split('-').map(Number);
  return { year, month, day: dayOfMonth } as CalendarDate;
};
const at = (iso: string) => new Date(iso);

/** Berlin is UTC+1 in January; quiet from 22:00 to 07:00 local time. */
const inBerlin: NotificationTimes = {
  timeZone: 'Europe/Berlin',
  quietHours: { startsAt: 22 * 60, endsAt: 7 * 60 },
};

describe('isLateReminder', () => {
  describe('a reminder not yet delivered to the app', () => {
    const due = { remindOn: day('2027-01-11') };

    it('is on time until five minutes after its day starts where the workspace is', () => {
      // 2027-01-11 00:00 in Berlin is 2027-01-10 23:00 UTC.
      expect(isLateReminder(due, { now: at('2027-01-10T23:05:00Z'), times: inBerlin })).toBe(false);
      expect(isLateReminder(due, { now: at('2027-01-10T23:05:01Z'), times: inBerlin })).toBe(true);
    });

    it('is not late before its day has come', () => {
      expect(isLateReminder(due, { now: at('2027-01-10T12:00:00Z'), times: inBerlin })).toBe(false);
    });

    it('counts from when it was scheduled, when that came after its day started', () => {
      const scheduledLate = { ...due, scheduledAt: at('2027-01-11T09:00:00Z') };

      expect(
        isLateReminder(scheduledLate, { now: at('2027-01-11T09:04:00Z'), times: inBerlin }),
      ).toBe(false);
      expect(
        isLateReminder(scheduledLate, { now: at('2027-01-11T09:06:00Z'), times: inBerlin }),
      ).toBe(true);
    });

    it('is late in quiet hours too, as reaching the app never waits for them', () => {
      expect(isLateReminder(due, { now: at('2027-01-11T02:00:00Z'), times: inBerlin })).toBe(true);
    });
  });

  describe('an urgent reminder in the app whose email has not gone out', () => {
    const owed = {
      remindOn: day('2027-01-11'),
      delivery: { deliveredAt: at('2027-01-11T09:00:00Z'), owesEmail: true },
    };

    it('is on time for five minutes after it reached the app, then late', () => {
      expect(isLateReminder(owed, { now: at('2027-01-11T09:05:00Z'), times: inBerlin })).toBe(
        false,
      );
      expect(isLateReminder(owed, { now: at('2027-01-11T09:05:01Z'), times: inBerlin })).toBe(true);
    });

    it('is not late while its email waits for quiet hours to end', () => {
      const atNight = {
        ...owed,
        delivery: { deliveredAt: at('2027-01-10T23:00:00Z'), owesEmail: true },
      };

      // 03:00 in Berlin: quiet.
      expect(isLateReminder(atNight, { now: at('2027-01-11T02:00:00Z'), times: inBerlin })).toBe(
        false,
      );
      // 07:04 in Berlin: quiet hours ended four minutes ago.
      expect(isLateReminder(atNight, { now: at('2027-01-11T06:04:00Z'), times: inBerlin })).toBe(
        false,
      );
      // 07:06 in Berlin: it could have gone out for six minutes.
      expect(isLateReminder(atNight, { now: at('2027-01-11T06:06:00Z'), times: inBerlin })).toBe(
        true,
      );
    });
  });

  it('is never late once it reached the app and owes no email', () => {
    const delivered = {
      remindOn: day('2027-01-11'),
      delivery: { deliveredAt: at('2027-01-11T09:00:00Z'), owesEmail: false },
    };

    expect(isLateReminder(delivered, { now: at('2027-01-12T09:00:00Z'), times: inBerlin })).toBe(
      false,
    );
  });
});
