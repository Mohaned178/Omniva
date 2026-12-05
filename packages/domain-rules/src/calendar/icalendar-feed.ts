/** One date or timed start to show in a calendar app. */
export interface FeedEntry {
  /** Stays the same for the same entry, so the app updates it rather than adding a second. */
  readonly uid: string;
  /** What the app shows; escaped here, so any text is safe. */
  readonly summary: string;
  /** The day, `YYYY-MM-DD`. */
  readonly date: string;
  /** A timed start as an instant (ISO 8601, UTC); absent for an all-day entry. */
  readonly startsAt?: string;
}

export interface ICalendarFeed {
  /** What the calendar app calls the subscription. */
  readonly name: string;
  /** When the feed was written, as an ISO 8601 instant. */
  readonly stampedAt: string;
  readonly entries: readonly FeedEntry[];
}

const LINE_END = '\r\n';
/** RFC 5545 §3.1: a line is at most 75 octets before its line end. */
const MAX_LINE_OCTETS = 75;
const CONTINUATION = ' ';

/**
 * A read-only iCalendar (RFC 5545) feed of dates. Timed starts are written in UTC, which needs
 * no time zone definition; a date with no time is an all-day entry.
 */
export function icalendarFeed({ name, stampedAt, entries }: ICalendarFeed): string {
  const stamp = utcStampOf(stampedAt);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Omniva//Calendar feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapedText(name)}`,
    ...entries.flatMap((entry) => linesOf(entry, stamp)),
    'END:VCALENDAR',
  ];
  return lines.map(folded).join(LINE_END) + LINE_END;
}

function linesOf(entry: FeedEntry, stamp: string): readonly string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${entry.uid}`,
    `DTSTAMP:${stamp}`,
    entry.startsAt === undefined
      ? `DTSTART;VALUE=DATE:${entry.date.replaceAll('-', '')}`
      : `DTSTART:${utcStampOf(entry.startsAt)}`,
    `SUMMARY:${escapedText(entry.summary)}`,
    'END:VEVENT',
  ];
}

/** `2027-03-15T14:30:00.000Z` as `20270315T143000Z`. */
function utcStampOf(instant: string): string {
  return new Date(instant)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

/** RFC 5545 §3.3.11: backslash, semicolon and comma are escaped, a line break becomes `\n`. */
function escapedText(text: string): string {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Breaks a long line into lines of at most 75 octets, each continuation starting with a space. */
function folded(line: string): string {
  const parts: string[] = [];
  let current = '';
  let currentOctets = 0;
  for (const character of line) {
    const octets = utf8OctetsOf(character);
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - CONTINUATION.length;
    if (currentOctets + octets > limit) {
      parts.push(current);
      current = '';
      currentOctets = 0;
    }
    current += character;
    currentOctets += octets;
  }
  parts.push(current);
  return parts.join(LINE_END + CONTINUATION);
}

const ONE_OCTET_BELOW = 0x80;
const TWO_OCTETS_BELOW = 0x800;
const THREE_OCTETS_BELOW = 0x10000;

/** How many octets one character takes in UTF-8, which is how a calendar app counts a line. */
function utf8OctetsOf(character: string): number {
  const codePoint = character.codePointAt(0) ?? 0;
  if (codePoint < ONE_OCTET_BELOW) return 1;
  if (codePoint < TWO_OCTETS_BELOW) return 2;
  return codePoint < THREE_OCTETS_BELOW ? 3 : 4;
}
