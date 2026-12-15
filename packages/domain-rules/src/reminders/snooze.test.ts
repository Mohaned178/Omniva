import type { CalendarDate } from '@omniva/domain-types';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { calendarDateOf } from '../calendar/calendar-date-of.js';
import { dayNumberOf } from '../calendar/day-number.js';
import type { DatedKeyDate } from './outstanding-due-notices.js';
import {
  askAgainDefaultDay,
  cappedAtItsDate,
  isOnAttentionList,
  isSnoozeAhead,
  isSnoozeWithinDate,
  snoozeEndHolding,
  snoozeWindow,
  weekSnoozeEnd,
} from './snooze.js';

const day = (iso: string): CalendarDate => {
  const [year, month, dayOfMonth] = iso.split('-').map(Number);
  return { year, month, day: dayOfMonth } as CalendarDate;
};
const exact = (iso: string): DatedKeyDate => ({ precision: 'exact', day: day(iso) });

describe('isOnAttentionList', () => {
  const today = day('2030-05-10');
  const farOff = exact('2030-07-01');

  it('keeps a reminder the user has done nothing about', () => {
    expect(isOnAttentionList({ status: 'open' }, today, farOff)).toBe(true);
  });

  it('takes a handled reminder off for good', () => {
    expect(isOnAttentionList({ status: 'handled' }, today, farOff)).toBe(false);
  });

  it('keeps a snoozed reminder off until its snooze ends, and brings it back that day', () => {
    const until = (iso: string) => ({ status: 'snoozed', until: day(iso) }) as const;
    expect(isOnAttentionList(until('2030-05-11'), today, farOff)).toBe(false);
    expect(isOnAttentionList(until('2030-05-10'), today, farOff)).toBe(true);
    expect(isOnAttentionList(until('2030-05-09'), today, farOff)).toBe(true);
  });

  it('brings a snoozed reminder back on its date, even if the snooze was stored past it', () => {
    const spotify = exact('2030-05-16');
    const storedPastTheDate = { status: 'snoozed', until: day('2030-05-20') } as const;

    expect(isOnAttentionList(storedPastTheDate, day('2030-05-15'), spotify)).toBe(false);
    expect(isOnAttentionList(storedPastTheDate, day('2030-05-16'), spotify)).toBe(true);
    expect(isOnAttentionList(storedPastTheDate, day('2030-05-17'), spotify)).toBe(true);
  });

  it('keeps a month-only date’s snooze until the month ends at the latest', () => {
    const monthOnly: DatedKeyDate = { precision: 'month', day: day('2030-05-01') };
    const stored = { status: 'snoozed', until: day('2030-06-15') } as const;

    expect(isOnAttentionList(stored, day('2030-05-30'), monthOnly)).toBe(false);
    expect(isOnAttentionList(stored, day('2030-05-31'), monthOnly)).toBe(true);
  });
});

describe('isSnoozeAhead', () => {
  const today = day('2030-05-10');

  it('accepts a snooze ending after today only', () => {
    expect(isSnoozeAhead(day('2030-05-11'), today)).toBe(true);
    expect(isSnoozeAhead(day('2030-05-10'), today)).toBe(false);
    expect(isSnoozeAhead(day('2030-05-09'), today)).toBe(false);
  });

  it('counts across a month boundary', () => {
    expect(isSnoozeAhead(day('2030-06-01'), day('2030-05-31'))).toBe(true);
  });
});

describe('isSnoozeWithinDate', () => {
  it('lets a snooze end on the date it is about, never after it', () => {
    const renewal = exact('2030-12-16');

    expect(isSnoozeWithinDate(day('2030-12-15'), renewal)).toBe(true);
    expect(isSnoozeWithinDate(day('2030-12-16'), renewal)).toBe(true);
    expect(isSnoozeWithinDate(day('2030-12-17'), renewal)).toBe(false);
  });

  it('counts a month-only date as its last day', () => {
    const monthOnly: DatedKeyDate = { precision: 'month', day: day('2028-02-01') };

    expect(isSnoozeWithinDate(day('2028-02-29'), monthOnly)).toBe(true);
    expect(isSnoozeWithinDate(day('2028-03-01'), monthOnly)).toBe(false);
  });
});

describe('cappedAtItsDate', () => {
  const renewal = exact('2030-12-16');

  it('stops a snooze stored past the date at the date', () => {
    expect(cappedAtItsDate({ status: 'snoozed', until: day('2030-12-20') }, renewal)).toEqual({
      status: 'snoozed',
      until: day('2030-12-16'),
    });
  });

  it('leaves a snooze within the date, and any other handling, as it is', () => {
    const within = { status: 'snoozed', until: day('2030-12-10') } as const;

    expect(cappedAtItsDate(within, renewal)).toBe(within);
    expect(cappedAtItsDate({ status: 'open' }, renewal)).toEqual({ status: 'open' });
    expect(cappedAtItsDate({ status: 'handled' }, renewal)).toEqual({ status: 'handled' });
  });
});

describe('snoozeEndHolding', () => {
  const renewal = exact('2030-12-16');
  const snoozed = (iso: string) => ({ status: 'snoozed', until: day(iso) }) as const;

  it('is the day the snooze ends while it still holds the reminder back', () => {
    expect(snoozeEndHolding(snoozed('2030-12-14'), day('2030-12-10'), renewal)).toEqual(
      day('2030-12-14'),
    );
  });

  it('is the date when the snooze was stored past it', () => {
    expect(snoozeEndHolding(snoozed('2030-12-20'), day('2030-12-10'), renewal)).toEqual(
      day('2030-12-16'),
    );
  });

  it('is nothing once the snooze has ended, or when nothing is snoozed', () => {
    expect(snoozeEndHolding(snoozed('2030-12-14'), day('2030-12-14'), renewal)).toBeUndefined();
    expect(snoozeEndHolding(snoozed('2030-12-20'), day('2030-12-16'), renewal)).toBeUndefined();
    expect(snoozeEndHolding({ status: 'open' }, day('2030-12-10'), renewal)).toBeUndefined();
    expect(snoozeEndHolding({ status: 'handled' }, day('2030-12-10'), renewal)).toBeUndefined();
  });
});

describe('snoozeWindow', () => {
  const today = day('2030-12-10');

  it('runs from tomorrow to the date', () => {
    expect(snoozeWindow(exact('2030-12-16'), today)).toEqual({
      earliest: day('2030-12-11'),
      latest: day('2030-12-16'),
    });
  });

  it('is a single day when the date is tomorrow', () => {
    expect(snoozeWindow(exact('2030-12-11'), today)).toEqual({
      earliest: day('2030-12-11'),
      latest: day('2030-12-11'),
    });
  });

  it('is nothing when the date is today or has passed, since no day is ahead of today and not after it', () => {
    expect(snoozeWindow(exact('2030-12-10'), today)).toBeUndefined();
    expect(snoozeWindow(exact('2030-12-01'), today)).toBeUndefined();
  });
});

describe('weekSnoozeEnd', () => {
  const today = day('2030-12-10');

  it('is a week on when the date is further off', () => {
    expect(weekSnoozeEnd(exact('2031-01-20'), today)).toEqual(day('2030-12-17'));
  });

  it('stops at the date when a week would pass it', () => {
    expect(weekSnoozeEnd(exact('2030-12-16'), today)).toEqual(day('2030-12-16'));
    expect(weekSnoozeEnd(exact('2030-12-11'), today)).toEqual(day('2030-12-11'));
  });

  it('is nothing when the date is today or has passed', () => {
    expect(weekSnoozeEnd(exact('2030-12-10'), today)).toBeUndefined();
  });
});

describe('askAgainDefaultDay', () => {
  const today = day('2030-12-10');

  it('is the day before the date', () => {
    expect(askAgainDefaultDay(exact('2030-12-16'), today)).toEqual(day('2030-12-15'));
    expect(askAgainDefaultDay(exact('2031-02-01'), today)).toEqual(day('2031-01-31'));
  });

  it('is tomorrow, which is the date itself, when the date is tomorrow', () => {
    expect(askAgainDefaultDay(exact('2030-12-11'), today)).toEqual(day('2030-12-11'));
  });

  it('is nothing when the date is today or has passed', () => {
    expect(askAgainDefaultDay(exact('2030-12-10'), today)).toBeUndefined();
  });
});

describe('what a snooze may be, for any day and any date', () => {
  const days = fc.integer({ min: 0, max: 4000 }).map((n) => addCalendarDays(day('2027-01-01'), n));
  const keyDates: fc.Arbitrary<DatedKeyDate> = fc
    .record({ precision: fc.constantFrom<'exact' | 'month'>('exact', 'month'), on: days })
    .map(({ precision, on }) => ({
      precision,
      day: precision === 'month' ? { ...on, day: 1 } : on,
    }));
  const snoozes = days.map((until) => ({ status: 'snoozed', until }) as const);
  const before = (a: CalendarDate, b: CalendarDate): boolean => dayNumberOf(a) <= dayNumberOf(b);

  it('never ends after the date it is about once capped, whatever was stored', () => {
    fc.assert(
      fc.property(keyDates, snoozes, (keyDate, snooze) => {
        const capped = cappedAtItsDate(snooze, keyDate);
        expect(capped.status).toBe('snoozed');
        if (capped.status === 'snoozed') {
          expect(isSnoozeWithinDate(capped.until, keyDate)).toBe(true);
          expect(before(capped.until, snooze.until)).toBe(true);
        }
      }),
    );
  });

  it('brings a snoozed reminder back by its date at the latest', () => {
    fc.assert(
      fc.property(keyDates, snoozes, (keyDate, snooze) => {
        // The platform's own date arithmetic, as an oracle for the month's last day.
        const lastDay =
          keyDate.precision === 'exact'
            ? keyDate.day
            : calendarDateOf(new Date(Date.UTC(keyDate.day.year, keyDate.day.month, 0)));
        expect(isOnAttentionList(snooze, lastDay, keyDate)).toBe(true);
      }),
    );
  });

  it('is offered, when there is room for one, as days that all pass the same checks', () => {
    fc.assert(
      fc.property(keyDates, days, (keyDate, today) => {
        const window = snoozeWindow(keyDate, today);
        for (const choice of [
          window && weekSnoozeEnd(keyDate, today),
          window && askAgainDefaultDay(keyDate, today),
        ]) {
          if (window === undefined) {
            expect(choice).toBeUndefined();
            continue;
          }
          expect(choice).toBeDefined();
          if (choice === undefined) continue;
          expect(isSnoozeAhead(choice, today)).toBe(true);
          expect(isSnoozeWithinDate(choice, keyDate)).toBe(true);
        }
      }),
    );
  });
});
