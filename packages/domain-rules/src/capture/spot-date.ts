import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { daysInMonth } from '../calendar/days-in-month.js';

/** A date found in a capture's text, and where the words that wrote it sit in that text. */
export interface SpottedDate {
  readonly date: CalendarDate;
  /** Index of the first character of the date as written. */
  readonly start: number;
  /** Index just past the last character of the date as written. */
  readonly end: number;
}

const MONTHS_PER_YEAR = 12;
/** Years the date hint can hold; below 1000 a four-digit group is a number, not a year. */
const FIRST_SPOTTED_YEAR = 1000;
const LAST_SPOTTED_YEAR = 9999;
/** The longest wait for a 29 February: 2096 to 2104, because 2100 is not a leap year. */
const MOST_YEARS_TO_NEXT_OCCURRENCE = 8;

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;
const SHORT_NAME_LENGTH = 3;
/** The short names are the first three letters, plus the common "Sept". */
const MONTH_WORDS = [
  ...MONTH_NAMES,
  ...MONTH_NAMES.map((name) => name.slice(0, SHORT_NAME_LENGTH)),
  'sept',
].sort((first, second) => second.length - first.length);

// A word or a number never starts or ends mid-way: "114 Dec" and "14 Decorating" are not dates.
const PRECEDED_BY_NO_WORD = String.raw`(?<![\p{L}\p{N}])`;
const FOLLOWED_BY_NO_WORD = String.raw`(?![\p{L}\p{N}])`;
// Numbers that run on into another ("14/12/27", "1.2.3", "14/12/2027/5") are not a date.
const PRECEDED_BY_NO_NUMBER = String.raw`(?<![\p{L}\p{N}./-])`;
const FOLLOWED_BY_NO_NUMBER = String.raw`(?!\p{N}|[./-]\p{N})`;
const ORDINAL_DAY = String.raw`(?<day>\d{1,2})(?:st|nd|rd|th)?`;
const WRITTEN_MONTH = `(?<month>${MONTH_WORDS.join('|')})(?!\\p{L})`;
// A time marker straight after a number: "9:00", "9.30", "10am", "10 pm", "18h".
const TIME_MARKER = String.raw`(?::\d|\.\d|\s?(?:am|pm|h)(?!\p{L}))`;
// A year, or no number straight after: "14 Dec 27" may be a year cut short, so it is declined
// rather than read as 14 Dec of whatever year comes next. A time ("14 Dec 9:00") is no year.
const YEAR_OR_NO_NUMBER = String.raw`(?:,?\s+(?<year>\d{4})(?!\p{N})|(?!,?\s+\d+(?!\p{N})(?!${TIME_MARKER})))`;
// "14 Dec 27" must not leave "Dec 27" to be read as a day of its own.
const NOT_AFTER_A_DAY = String.raw`(?<!\d(?:st|nd|rd|th)?,?\s+)`;

interface DatePattern {
  readonly regex: RegExp;
  readonly monthOf: (month: string) => number;
}

const monthByName = (name: string): number =>
  MONTH_NAMES.findIndex((full) => full.startsWith(name.slice(0, SHORT_NAME_LENGTH).toLowerCase())) +
  1;

const pattern = (source: string, monthOf: DatePattern['monthOf']): DatePattern => ({
  regex: new RegExp(source, 'giu'),
  monthOf,
});

const PATTERNS: readonly DatePattern[] = [
  // "14 Dec", "14th December 2027"
  pattern(
    `${PRECEDED_BY_NO_WORD}${ORDINAL_DAY}\\s+${WRITTEN_MONTH}${YEAR_OR_NO_NUMBER}`,
    monthByName,
  ),
  // "Dec 14", "December 14th, 2027"
  pattern(
    `${PRECEDED_BY_NO_WORD}${NOT_AFTER_A_DAY}${WRITTEN_MONTH}\\s+${ORDINAL_DAY}${FOLLOWED_BY_NO_WORD}${YEAR_OR_NO_NUMBER}`,
    monthByName,
  ),
  // "14/12/2027": a day and month in numbers need a year, or "1/2 price" would be 1 February
  pattern(
    String.raw`${PRECEDED_BY_NO_NUMBER}(?<day>\d{1,2})/(?<month>\d{1,2})/(?<year>\d{4})${FOLLOWED_BY_NO_NUMBER}`,
    Number,
  ),
  // "14-12-2027", "14.12.2027"
  pattern(
    String.raw`${PRECEDED_BY_NO_NUMBER}(?<day>\d{1,2})(?<separator>[.-])(?<month>\d{1,2})\k<separator>(?<year>\d{4})${FOLLOWED_BY_NO_NUMBER}`,
    Number,
  ),
  // "2027-12-14"
  pattern(
    String.raw`${PRECEDED_BY_NO_NUMBER}(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})${FOLLOWED_BY_NO_NUMBER}`,
    Number,
  ),
];

/** The next time a day and month come round, counting today; undefined if that day never does. */
function nextOccurrence(month: number, day: number, today: CalendarDate): CalendarDate | undefined {
  for (let year = today.year; year <= today.year + MOST_YEARS_TO_NEXT_OCCURRENCE; year += 1) {
    if (day > daysInMonth(year, month)) continue;
    const candidate = { year, month, day };
    if (dayNumberOf(candidate) >= dayNumberOf(today)) return candidate;
  }
  return undefined;
}

function dateWritten(
  { day, month, year }: { day: number; month: number; year: number | undefined },
  today: CalendarDate,
): CalendarDate | undefined {
  if (month < 1 || month > MONTHS_PER_YEAR || day < 1) return undefined;
  if (year === undefined) return nextOccurrence(month, day, today);
  if (year < FIRST_SPOTTED_YEAR || year > LAST_SPOTTED_YEAR) return undefined;
  return day <= daysInMonth(year, month) ? { year, month, day } : undefined;
}

function spotsOf(
  { regex, monthOf }: DatePattern,
  text: string,
  today: CalendarDate,
): SpottedDate[] {
  return [...text.matchAll(regex)].flatMap((match) => {
    const { day, month, year } = match.groups ?? {};
    if (day === undefined || month === undefined) return [];
    const date = dateWritten(
      {
        day: Number(day),
        month: monthOf(month),
        year: year === undefined ? undefined : Number(year),
      },
      today,
    );
    return date === undefined
      ? []
      : [{ date, start: match.index, end: match.index + match[0].length }];
  });
}

/**
 * Spots a date in what the user types ("renews 14 Dec") so Quick add can offer it as the
 * capture's date hint (GLOSSARY.md, Date spotting; story 147). Fixed rules, no AI:
 *
 * - Names and numbers: "14 Dec", "Dec 14, 2027", "14/12/2027", "14-12-2027", "14.12.2027",
 *   "2027-12-14". English month names, in full or short, in any case, with "14th" allowed.
 *   Numbers are always day first.
 * - No relative words ("tomorrow", "next Monday") and no month alone ("Dec 2027"): the hint
 *   holds a whole day, and Omniva never guesses what the user did not write.
 * - A date with a year is offered as written, even in the past. One written with a month name
 *   and no year means its next occurrence counting from `today` (today itself counts); `today`
 *   is the day in the workspace's time zone, never the device's.
 * - A date written with a month name and followed straight away by a number that is not a
 *   four-digit year ("14 Dec 27") is declined: the number may be a year cut short, and no year
 *   may be assumed. A number with a time marker ("14 Dec 9:00", "14 Dec 10am") is a time, not a
 *   year.
 * - Numbers need a year: "14/12" or "1/2 price" is not a date.
 * - A day the calendar does not have (31 Feb) is not offered; the next real date in the text is.
 *   With several dates, the one written first is offered.
 */
export function spotDate(text: string, today: CalendarDate): SpottedDate | undefined {
  return PATTERNS.flatMap((candidate) => spotsOf(candidate, text, today)).reduce<
    SpottedDate | undefined
  >(
    (first, spotted) =>
      first === undefined ||
      spotted.start < first.start ||
      (spotted.start === first.start && spotted.end > first.end)
        ? spotted
        : first,
    undefined,
  );
}
