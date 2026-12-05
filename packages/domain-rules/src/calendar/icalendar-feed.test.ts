import { describe, expect, it } from 'vitest';
import { icalendarFeed, type FeedEntry } from './icalendar-feed.js';

const STAMP = '2027-03-01T09:00:00.000Z';

function entry(overrides: Partial<FeedEntry> = {}): FeedEntry {
  return { uid: 'a-1@omniva', summary: 'Important date', date: '2027-03-15', ...overrides };
}

/** The octets a line takes in UTF-8: each percent-escape is one, and so is each plain character. */
function octetsOf(line: string): number {
  return encodeURIComponent(line).replace(/%[0-9A-F]{2}/g, '.').length;
}

function linesOf(text: string): readonly string[] {
  return text.split('\r\n');
}

describe('icalendarFeed', () => {
  it('wraps the entries in a calendar the apps can subscribe to, with CRLF line endings', () => {
    const text = icalendarFeed({ name: 'Omniva', stampedAt: STAMP, entries: [entry()] });

    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text).not.toMatch(/(^|[^\r])\n/);
    expect(linesOf(text)).toContain('X-WR-CALNAME:Omniva');
  });

  it('writes a date with no time as an all-day entry', () => {
    const lines = linesOf(icalendarFeed({ name: 'Omniva', stampedAt: STAMP, entries: [entry()] }));

    expect(lines).toContain('BEGIN:VEVENT');
    expect(lines).toContain('UID:a-1@omniva');
    expect(lines).toContain('DTSTAMP:20270301T090000Z');
    expect(lines).toContain('DTSTART;VALUE=DATE:20270315');
    expect(lines).toContain('SUMMARY:Important date');
    expect(lines).toContain('END:VEVENT');
  });

  it('writes a timed start as a moment in UTC, which needs no time zone definition', () => {
    const lines = linesOf(
      icalendarFeed({
        name: 'Omniva',
        stampedAt: STAMP,
        entries: [entry({ startsAt: '2027-03-15T14:30:00.000Z' })],
      }),
    );

    expect(lines).toContain('DTSTART:20270315T143000Z');
    expect(lines.some((line) => line.startsWith('DTSTART;VALUE=DATE'))).toBe(false);
  });

  it('escapes what would end a text value, so a title cannot add properties of its own', () => {
    const text = icalendarFeed({
      name: 'Omniva',
      stampedAt: STAMP,
      entries: [entry({ summary: 'Rent, due; paid\\ now\nEND:VEVENT\r\nATTENDEE:mailto:x@y.z' })],
    });

    expect(linesOf(text)).toContain(
      'SUMMARY:Rent\\, due\\; paid\\\\ now\\nEND:VEVENT\\nATTENDEE:mailto:x@y.z',
    );
    expect(linesOf(text).filter((line) => line === 'END:VEVENT')).toHaveLength(1);
    expect(linesOf(text).some((line) => line.startsWith('ATTENDEE'))).toBe(false);
  });

  it('folds lines longer than 75 octets, never inside a multi-byte character', () => {
    const summary = 'é'.repeat(100);
    const text = icalendarFeed({
      name: 'Omniva',
      stampedAt: STAMP,
      entries: [entry({ summary })],
    });

    const lines = linesOf(text);
    for (const line of lines) expect(octetsOf(line)).toBeLessThanOrEqual(75);
    const unfolded = text.replaceAll('\r\n ', '');
    expect(unfolded).toContain(`SUMMARY:${summary}`);
  });

  it('writes an empty calendar when there is nothing to show', () => {
    const text = icalendarFeed({ name: 'Omniva', stampedAt: STAMP, entries: [] });

    expect(text).not.toContain('BEGIN:VEVENT');
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
