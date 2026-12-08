import { describe, expect, it } from 'vitest';
import { howLongAgo } from './how-long-ago.js';

const NOW = new Date('2026-12-08T10:00:00Z');

describe('howLongAgo', () => {
  it('is now for the first minute', () => {
    expect(howLongAgo(new Date('2026-12-08T09:59:30Z'), NOW, 'UTC')).toEqual({ unit: 'now' });
  });

  it('counts minutes within the hour, even across midnight', () => {
    expect(howLongAgo(new Date('2026-12-08T09:15:00Z'), NOW, 'UTC')).toEqual({
      unit: 'minute',
      amount: 45,
    });
    expect(
      howLongAgo(new Date('2026-12-08T00:10:00Z'), new Date('2026-12-08T00:30:00Z'), 'UTC'),
    ).toEqual({ unit: 'minute', amount: 20 });
  });

  it('counts whole hours earlier the same day', () => {
    expect(howLongAgo(new Date('2026-12-08T07:30:00Z'), NOW, 'UTC')).toEqual({
      unit: 'hour',
      amount: 2,
    });
  });

  it('counts days on the calendar of the time zone, so yesterday evening is yesterday', () => {
    expect(howLongAgo(new Date('2026-12-07T23:00:00Z'), NOW, 'UTC')).toEqual({
      unit: 'day',
      amount: 1,
    });
    // 23:00 UTC on the 7th was 18:00 there, and now is 05:00 on the 8th.
    expect(howLongAgo(new Date('2026-12-07T23:00:00Z'), NOW, 'America/New_York')).toEqual({
      unit: 'day',
      amount: 1,
    });
    expect(howLongAgo(new Date('2026-12-05T12:00:00Z'), NOW, 'UTC')).toEqual({
      unit: 'day',
      amount: 3,
    });
  });

  it('gives a date once a week has passed', () => {
    expect(howLongAgo(new Date('2026-12-01T12:00:00Z'), NOW, 'UTC')).toEqual({ unit: 'date' });
  });

  it('treats an instant slightly ahead of this device as now', () => {
    expect(howLongAgo(new Date('2026-12-08T10:00:20Z'), NOW, 'UTC')).toEqual({ unit: 'now' });
  });
});
