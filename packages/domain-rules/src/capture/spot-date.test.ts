import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { spotDate } from './spot-date.js';

const date = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });
const TODAY = date(2026, 12, 12);

const dateSpottedIn = (text: string, today: CalendarDate = TODAY): CalendarDate | undefined =>
  spotDate(text, today)?.date;

// An independent oracle: the platform calendar, not the rule's own days-in-month table.
const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

describe('spotDate', () => {
  describe('with a month name', () => {
    it('spots a day, a month name and a year, and says where it sits in the text', () => {
      const text = 'renews 14 Dec 2027, check the price';
      const spotted = spotDate(text, TODAY);

      expect(spotted?.date).toEqual(date(2027, 12, 14));
      expect(text.slice(spotted?.start, spotted?.end)).toBe('14 Dec 2027');
    });

    it.each([
      ['14 December 2027', date(2027, 12, 14)],
      ['Dec 14, 2027', date(2027, 12, 14)],
      ['December 14 2027', date(2027, 12, 14)],
      ['3 Mar 2028', date(2028, 3, 3)],
      ['1 sept 2027', date(2027, 9, 1)],
      ['Sept 1, 2027', date(2027, 9, 1)],
      ['1 September 2027', date(2027, 9, 1)],
      ['5 may 2027', date(2027, 5, 5)],
    ])('spots "%s" as written', (text, expected) => {
      expect(dateSpottedIn(text)).toEqual(expected);
    });

    it('ignores capital letters and reads an ordinal ending on the day', () => {
      expect(dateSpottedIn('14th DEC 2027')).toEqual(date(2027, 12, 14));
      expect(dateSpottedIn('due dec 2nd, 2027')).toEqual(date(2027, 12, 2));
      expect(dateSpottedIn('the 1st Jan 2028')).toEqual(date(2028, 1, 1));
      expect(dateSpottedIn('Mar 3rd 2028')).toEqual(date(2028, 3, 3));
    });

    it('reads every month by its full name and by its short name', () => {
      const names = [
        ['January', 'Jan'],
        ['February', 'Feb'],
        ['March', 'Mar'],
        ['April', 'Apr'],
        ['May', 'May'],
        ['June', 'Jun'],
        ['July', 'Jul'],
        ['August', 'Aug'],
        ['September', 'Sep'],
        ['October', 'Oct'],
        ['November', 'Nov'],
        ['December', 'Dec'],
      ] as const;
      names.forEach(([full, short], index) => {
        const expected = date(2027, index + 1, 9);
        expect(dateSpottedIn(`9 ${full} 2027`)).toEqual(expected);
        expect(dateSpottedIn(`9 ${short} 2027`)).toEqual(expected);
        expect(dateSpottedIn(`${short} 9 2027`)).toEqual(expected);
      });
    });

    it('does not read part of another word as a month or a day', () => {
      expect(spotDate('14 Decorating tips', TODAY)).toBeUndefined();
      expect(spotDate('14 marching bands', TODAY)).toBeUndefined();
      expect(spotDate('Maybe 14', TODAY)).toBeUndefined();
      expect(spotDate('114 Dec 2027', TODAY)).toBeUndefined();
      expect(spotDate('Dec 14x', TODAY)).toBeUndefined();
    });

    it('offers a past date as written when it has a year', () => {
      expect(dateSpottedIn('paid 3 Jan 2020')).toEqual(date(2020, 1, 3));
    });

    it('does not spot a day followed by a number that is not a four-digit year', () => {
      // "27" may be a year cut short, and reading 14 Dec on its own could offer the wrong year.
      expect(spotDate('14 Dec 27', TODAY)).toBeUndefined();
      expect(spotDate('Dec 14 27', TODAY)).toBeUndefined();
      expect(spotDate('Dec 14, 27', TODAY)).toBeUndefined();
      expect(spotDate('14th December, 27', TODAY)).toBeUndefined();
      expect(spotDate('renews 14 Dec 127', TODAY)).toBeUndefined();
      expect(spotDate('renews 14 Dec 20277', TODAY)).toBeUndefined();
    });

    it('still spots a day followed by its year, or by words', () => {
      expect(dateSpottedIn('renews 14 Dec 2027')).toEqual(date(2027, 12, 14));
      expect(dateSpottedIn('Dec 14, 2027 5 items')).toEqual(date(2027, 12, 14));
      // A comma and words after the date do not make a number follow it, so it stands.
      expect(dateSpottedIn('14 Dec, then 3 more')).toEqual(date(2026, 12, 14));
      // A number straight after it is declined, whatever the number means: "3 more" could be a year.
      expect(spotDate('14 Dec 3 more', TODAY)).toBeUndefined();
    });

    it('spots a day followed by a time, as the number is not a year', () => {
      expect(dateSpottedIn('renews 14 Dec 9:00')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('14 Dec at 10am')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('14 Dec 10 am')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('14 Dec 10 PM')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('14 Dec 9.30')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('14 Dec 18h')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('Dec 14 9:00')).toEqual(date(2026, 12, 14));
    });

    it('still declines a cut-short year that only looks a little like a time', () => {
      expect(spotDate('14 Dec 10 amazing things', TODAY)).toBeUndefined();
      expect(spotDate('14 Dec 27', TODAY)).toBeUndefined();
      expect(spotDate('Dec 14, 27', TODAY)).toBeUndefined();
      expect(spotDate('14 Dec 3 more', TODAY)).toBeUndefined();
    });

    it('does not spot a month alone, even with a year', () => {
      expect(spotDate('renews in Dec', TODAY)).toBeUndefined();
      expect(spotDate('renews Dec 2027', TODAY)).toBeUndefined();
      expect(spotDate('renews December, 2027', TODAY)).toBeUndefined();
    });
  });

  describe('with numbers', () => {
    it.each([
      ['14/12/2027', date(2027, 12, 14)],
      ['14-12-2027', date(2027, 12, 14)],
      ['14.12.2027', date(2027, 12, 14)],
      ['4/5/2027', date(2027, 5, 4)],
      ['04/05/2027', date(2027, 5, 4)],
      ['2027-12-14', date(2027, 12, 14)],
      ['2027-01-05', date(2027, 1, 5)],
    ])('spots "%s"', (text, expected) => {
      expect(dateSpottedIn(text)).toEqual(expected);
    });

    it('always reads the day first, never the month first', () => {
      expect(dateSpottedIn('03/04/2027')).toEqual(date(2027, 4, 3));
      expect(spotDate('12/14/2027', TODAY)).toBeUndefined();
    });

    it('a fraction such as 1/2 is not a date', () => {
      expect(spotDate('1/2 price', TODAY)).toBeUndefined();
      expect(spotDate('renews 14/12', TODAY)).toBeUndefined();
    });

    it('a day and month in numbers need a year', () => {
      expect(spotDate('renews 14-12', TODAY)).toBeUndefined();
      expect(spotDate('renews 14.12', TODAY)).toBeUndefined();
      expect(dateSpottedIn('renews 14/12/2027')).toEqual(date(2027, 12, 14));
    });

    it('does not spot a two-digit year, a month alone or loose numbers', () => {
      expect(spotDate('14/12/27', TODAY)).toBeUndefined();
      expect(spotDate('14.12.27', TODAY)).toBeUndefined();
      expect(spotDate('2027-12', TODAY)).toBeUndefined();
      expect(spotDate('v1.2.3', TODAY)).toBeUndefined();
      expect(spotDate('call 0123 456 7890', TODAY)).toBeUndefined();
      expect(spotDate('price 3.50', TODAY)).toBeUndefined();
      expect(spotDate('14/12/2027/5', TODAY)).toBeUndefined();
      expect(spotDate('x2027-12-14', TODAY)).toBeUndefined();
    });

    it('does not read a year that cannot be one', () => {
      expect(spotDate('14/12/0027', TODAY)).toBeUndefined();
      expect(spotDate('14 Dec 0027', TODAY)).toBeUndefined();
    });
  });

  describe('with no year', () => {
    it('counts from today in the workspace time zone, so a day still to come is this year', () => {
      expect(dateSpottedIn('renews 14 Dec')).toEqual(date(2026, 12, 14));
      expect(dateSpottedIn('Dec 14')).toEqual(date(2026, 12, 14));
    });

    it('counts today itself', () => {
      expect(dateSpottedIn('14 Dec', date(2026, 12, 14))).toEqual(date(2026, 12, 14));
    });

    it('moves a day that has already passed to next year', () => {
      expect(dateSpottedIn('11 Dec')).toEqual(date(2027, 12, 11));
      expect(dateSpottedIn('3 Jan')).toEqual(date(2027, 1, 3));
    });

    it('puts 29 February on the next leap year, skipping 2100', () => {
      expect(dateSpottedIn('29 Feb')).toEqual(date(2028, 2, 29));
      expect(dateSpottedIn('29 Feb', date(2096, 3, 1))).toEqual(date(2104, 2, 29));
      expect(dateSpottedIn('29 Feb', date(2028, 2, 29))).toEqual(date(2028, 2, 29));
    });
  });

  describe('when the text holds no date, or a date that cannot be', () => {
    it('spots nothing in text without a date or without any text', () => {
      expect(spotDate('', TODAY)).toBeUndefined();
      expect(spotDate('Garage quote for new brakes', TODAY)).toBeUndefined();
    });

    it('does not spot relative words', () => {
      expect(spotDate('call tomorrow', TODAY)).toBeUndefined();
      expect(spotDate('renews today', TODAY)).toBeUndefined();
      expect(spotDate('next Monday', TODAY)).toBeUndefined();
      expect(spotDate('in 2 weeks', TODAY)).toBeUndefined();
    });

    it('does not offer a day the calendar does not have', () => {
      expect(spotDate('31 Feb 2027', TODAY)).toBeUndefined();
      expect(spotDate('30 February', TODAY)).toBeUndefined();
      expect(spotDate('29 Feb 2027', TODAY)).toBeUndefined();
      expect(spotDate('31/04/2027', TODAY)).toBeUndefined();
      expect(spotDate('32/1/2027', TODAY)).toBeUndefined();
      expect(spotDate('0 Jan 2027', TODAY)).toBeUndefined();
      expect(spotDate('2027-13-01', TODAY)).toBeUndefined();
      expect(spotDate('2027-02-30', TODAY)).toBeUndefined();
    });
  });

  describe('when the text holds several dates', () => {
    it('offers the first one written, whatever its format', () => {
      expect(dateSpottedIn('from 5 Jan 2027 to 3 Jan 2027')).toEqual(date(2027, 1, 5));
      expect(dateSpottedIn('2027-03-01 or 4 Feb 2027')).toEqual(date(2027, 3, 1));
      expect(dateSpottedIn('4 Feb 2027 or 2027-03-01')).toEqual(date(2027, 2, 4));
      expect(dateSpottedIn('14/12/2027 then Dec 1, 2027')).toEqual(date(2027, 12, 14));
    });

    it('skips a date that cannot be and offers the next one', () => {
      expect(dateSpottedIn('31 Feb or 3 Mar 2027')).toEqual(date(2027, 3, 3));
    });
  });

  describe('for every day on the calendar', () => {
    const years = fc.integer({ min: 1000, max: 9999 });
    const calendarDates = fc
      .record({ year: years, month: fc.integer({ min: 1, max: 12 }), dayOffset: fc.nat(30) })
      .map(({ year, month, dayOffset }) =>
        date(year, month, 1 + (dayOffset % daysInMonth(year, month))),
      );
    const todays = fc
      .record({
        year: fc.integer({ min: 1000, max: 9000 }),
        month: fc.integer({ min: 1, max: 12 }),
        dayOffset: fc.nat(30),
      })
      .map(({ year, month, dayOffset }) =>
        date(year, month, 1 + (dayOffset % daysInMonth(year, month))),
      );

    const pad = (value: number): string => String(value).padStart(2, '0');
    const SHORT_MONTHS = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const writtenWays: ((day: CalendarDate) => string)[] = [
      ({ year, month, day }) => `${String(day)} ${SHORT_MONTHS[month - 1] ?? ''} ${String(year)}`,
      ({ year, month, day }) =>
        `${String(day)}th ${(SHORT_MONTHS[month - 1] ?? '').toUpperCase()}, ${String(year)}`,
      ({ year, month, day }) => `${SHORT_MONTHS[month - 1] ?? ''} ${String(day)}, ${String(year)}`,
      ({ year, month, day }) => `${pad(day)}/${pad(month)}/${String(year)}`,
      ({ year, month, day }) => `${String(day)}-${String(month)}-${String(year)}`,
      ({ year, month, day }) => `${pad(day)}.${pad(month)}.${String(year)}`,
      ({ year, month, day }) => `${String(year)}-${pad(month)}-${pad(day)}`,
    ];
    const surroundings = fc.constantFrom(
      ['', ''],
      ['renews ', ''],
      ['due: ', ' for sure'],
      ['(', ')'],
      ['Garage quote, ', '.'],
    );

    it('spots back a day written in any supported way, wherever it sits in the text', () => {
      fc.assert(
        fc.property(
          calendarDates,
          fc.nat(writtenWays.length - 1),
          surroundings,
          todays,
          (day, way, [before, after], today) => {
            const written = writtenWays[way]?.(day) ?? '';
            const text = `${before}${written}${after}`;
            const spotted = spotDate(text, today);

            expect(spotted?.date).toEqual(day);
            expect(text.slice(spotted?.start, spotted?.end)).toBe(written);
          },
        ),
      );
    });

    it('never offers a day with no year before today, and never more than a leap cycle away', () => {
      const MOST_DAYS_TO_NEXT_OCCURRENCE = 8 * 366;
      fc.assert(
        fc.property(
          fc.record({
            month: fc.integer({ min: 1, max: 12 }),
            day: fc.integer({ min: 1, max: 31 }),
          }),
          todays,
          ({ month, day }, today) => {
            const spotted = spotDate(`${String(day)} ${SHORT_MONTHS[month - 1] ?? ''}`, today);
            if (day > daysInMonth(2000, month)) {
              expect(spotted).toBeUndefined();
              return;
            }
            const offered = spotted?.date;
            if (offered === undefined) throw new Error('a real day should be spotted');
            expect(dayNumberOf(offered)).toBeGreaterThanOrEqual(dayNumberOf(today));
            expect(dayNumberOf(offered) - dayNumberOf(today)).toBeLessThanOrEqual(
              MOST_DAYS_TO_NEXT_OCCURRENCE,
            );
            expect(offered.day).toBe(day);
            expect(offered.month).toBe(month);
          },
        ),
      );
    });

    it('never fails, whatever is typed', () => {
      fc.assert(
        fc.property(fc.string({ unit: 'binary' }), todays, (text, today) => {
          const spotted = spotDate(text, today);
          if (spotted !== undefined) {
            expect(spotted.start).toBeGreaterThanOrEqual(0);
            expect(spotted.end).toBeLessThanOrEqual(text.length);
          }
        }),
      );
    });
  });
});
