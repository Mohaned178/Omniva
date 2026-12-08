import { describe, expect, it } from 'vitest';
import { shouldNudgeAboutInbox } from './inbox-nudge.js';

const NOW = new Date('2026-12-08T10:00:00Z');

describe('shouldNudgeAboutInbox', () => {
  it('stays quiet when nothing is waiting', () => {
    expect(shouldNudgeAboutInbox([], NOW, 'UTC')).toBe(false);
  });

  it('stays quiet while every capture has waited under three days', () => {
    const waiting = [
      { capturedAt: '2026-12-08T09:00:00Z' },
      { capturedAt: '2026-12-06T09:00:00Z' },
    ];
    expect(shouldNudgeAboutInbox(waiting, NOW, 'UTC')).toBe(false);
  });

  it('nudges once one capture has waited three days', () => {
    const waiting = [
      { capturedAt: '2026-12-08T09:00:00Z' },
      { capturedAt: '2026-12-05T23:00:00Z' },
    ];
    expect(shouldNudgeAboutInbox(waiting, NOW, 'UTC')).toBe(true);
  });

  it('counts the days on the calendar of the workspace time zone, not in UTC', () => {
    // Captured 5 Dec 23:30 in Los Angeles (UTC-8) is already 6 Dec in UTC.
    const waiting = [{ capturedAt: '2026-12-06T07:30:00Z' }];
    expect(shouldNudgeAboutInbox(waiting, new Date('2026-12-08T12:00:00Z'), 'UTC')).toBe(false);
    expect(
      shouldNudgeAboutInbox(waiting, new Date('2026-12-08T12:00:00Z'), 'America/Los_Angeles'),
    ).toBe(true);
  });
});
