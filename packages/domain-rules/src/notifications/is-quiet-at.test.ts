import { describe, expect, it } from 'vitest';
import { isQuietAt, type QuietHours } from './is-quiet-at.js';

const at = (iso: string): Date => new Date(iso);
const minutes = (hour: number, minute = 0): number => hour * 60 + minute;
const NIGHT: QuietHours = { startsAt: minutes(22), endsAt: minutes(7) };

describe('isQuietAt', () => {
  it('is quiet through the night, across midnight, by the user’s own clock', () => {
    const inBerlin = { timeZone: 'Europe/Berlin', quietHours: NIGHT };

    expect(isQuietAt(at('2027-01-10T21:30:00Z'), inBerlin)).toBe(true); // 22:30
    expect(isQuietAt(at('2027-01-11T02:00:00Z'), inBerlin)).toBe(true); // 03:00
    expect(isQuietAt(at('2027-01-11T09:00:00Z'), inBerlin)).toBe(false); // 10:00
  });

  it('starts quiet hours on their first minute and ends them on their last', () => {
    const inUtc = { timeZone: 'UTC', quietHours: NIGHT };

    expect(isQuietAt(at('2027-01-10T21:59:00Z'), inUtc)).toBe(false);
    expect(isQuietAt(at('2027-01-10T22:00:00Z'), inUtc)).toBe(true);
    expect(isQuietAt(at('2027-01-11T06:59:00Z'), inUtc)).toBe(true);
    expect(isQuietAt(at('2027-01-11T07:00:00Z'), inUtc)).toBe(false);
  });

  it('keeps quiet hours that fall within one day, such as a working night shift’s sleep', () => {
    const daySleep = { timeZone: 'UTC', quietHours: { startsAt: minutes(9), endsAt: minutes(17) } };

    expect(isQuietAt(at('2027-01-10T12:00:00Z'), daySleep)).toBe(true);
    expect(isQuietAt(at('2027-01-10T08:59:00Z'), daySleep)).toBe(false);
    expect(isQuietAt(at('2027-01-10T23:00:00Z'), daySleep)).toBe(false);
  });

  it('is never quiet without quiet hours', () => {
    expect(isQuietAt(at('2027-01-11T02:00:00Z'), { timeZone: 'UTC' })).toBe(false);
  });

  it('follows the local clock on the night summer time begins', () => {
    // Berlin skips 02:00–03:00 on 28 March 2027 (01:00 UTC). Quiet until 02:30 ends at 03:00.
    const untilHalfPastTwo = {
      timeZone: 'Europe/Berlin',
      quietHours: { startsAt: minutes(22), endsAt: minutes(2, 30) },
    };

    expect(isQuietAt(at('2027-03-28T00:59:00Z'), untilHalfPastTwo)).toBe(true); // 01:59
    expect(isQuietAt(at('2027-03-28T01:00:00Z'), untilHalfPastTwo)).toBe(false); // 03:00
  });

  it('follows the local clock on the night summer time ends', () => {
    // Berlin repeats 02:00–03:00 on 31 October 2027: quiet until 07:00 lasts nine real hours.
    const inBerlin = { timeZone: 'Europe/Berlin', quietHours: NIGHT };

    expect(isQuietAt(at('2027-10-30T19:59:00Z'), inBerlin)).toBe(false); // 21:59 summer time
    expect(isQuietAt(at('2027-10-30T20:00:00Z'), inBerlin)).toBe(true); // 22:00 summer time
    expect(isQuietAt(at('2027-10-31T05:59:00Z'), inBerlin)).toBe(true); // 06:59 winter time
    expect(isQuietAt(at('2027-10-31T06:00:00Z'), inBerlin)).toBe(false); // 07:00 winter time
  });

  it('moves with the user: the same moment is night in one time zone and day in another', () => {
    const moment = at('2027-01-10T23:00:00Z');

    expect(isQuietAt(moment, { timeZone: 'Europe/London', quietHours: NIGHT })).toBe(true);
    expect(isQuietAt(moment, { timeZone: 'Asia/Tokyo', quietHours: NIGHT })).toBe(false); // 08:00
    expect(isQuietAt(moment, { timeZone: 'America/New_York', quietHours: NIGHT })).toBe(false); // 18:00
  });
});
