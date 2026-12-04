import { describe, expect, it } from 'vitest';
import { tripStatusOf } from './trip-status.js';

const TRIP = { startsOn: '2027-03-10', endsOn: '2027-03-17' };

function statusOn(day: string, trip: Parameters<typeof tripStatusOf>[1] = TRIP) {
  const [year, month, date] = day.split('-').map(Number);
  return tripStatusOf({ year: year ?? 0, month: month ?? 0, day: date ?? 0 }, trip);
}

describe('a trip by date', () => {
  it('is upcoming until its first day', () => {
    expect(statusOn('2027-03-09')).toBe('upcoming');
  });

  it('is in progress on its first and its last day', () => {
    expect(statusOn('2027-03-10')).toBe('in_progress');
    expect(statusOn('2027-03-17')).toBe('in_progress');
  });

  it('is past the day after it ends', () => {
    expect(statusOn('2027-03-18')).toBe('past');
  });

  it('has no status while a date is missing, only a month or not a date', () => {
    expect(statusOn('2027-03-12', { startsOn: '2027-03-10' })).toBe('undated');
    expect(statusOn('2027-03-12', { startsOn: '2027-03', endsOn: '2027-03-17' })).toBe('undated');
    expect(statusOn('2027-03-12', { startsOn: 'missing', endsOn: '2027-03-17' })).toBe('undated');
  });
});
