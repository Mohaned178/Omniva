import { describe, expect, it } from 'vitest';
import { priceHistory, type PriceEdit } from './price-history.js';

const at = (text: string) => new Date(`${text}T09:00:00Z`);
const CREATED = at('2026-03-01');
const NOW = at('2027-03-01');
const edit = (on: string, before: number | null, after: number | null): PriceEdit => ({
  at: at(on),
  before,
  after,
});

describe('the price history of an Obligation', () => {
  it('has nothing to show for a price that was never recorded', () => {
    expect(priceHistory({ createdAt: CREATED, now: NOW, edits: [] })).toEqual({
      prices: [],
      yearOnYear: undefined,
    });
  });

  it('is the price the record was made with, when no edit ever changed it', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [],
      currentMinorUnits: 9_99,
    });

    expect(history.prices).toEqual([{ since: CREATED, minorUnits: 9_99 }]);
    expect(history.yearOnYear).toEqual({ from: 9_99, to: 9_99, percent: 0 });
  });

  it('starts from the price the record first had, which is where the first change began', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-09-01', 9_99, 11_99)],
    });

    expect(history.prices).toEqual([
      { since: CREATED, minorUnits: 9_99 },
      { since: at('2026-09-01'), minorUnits: 11_99 },
    ]);
  });

  it('puts every change in order, however the edits arrive', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-12-01', 11_99, 12_99), edit('2026-09-01', 9_99, 11_99)],
    });

    expect(history.prices.map(({ minorUnits }) => minorUnits)).toEqual([9_99, 11_99, 12_99]);
  });

  it('compares today’s price with the one a year ago', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-09-01', 10_00, 12_00)],
    });

    expect(history.yearOnYear).toEqual({ from: 10_00, to: 12_00, percent: 20 });
  });

  it('finds the price in force a year ago, not the first one', () => {
    const history = priceHistory({
      createdAt: at('2025-12-01'),
      now: NOW,
      edits: [edit('2026-01-01', 8_00, 10_00), edit('2026-06-01', 10_00, 11_00)],
    });

    // A year before 1 March 2027 is 1 March 2026, when the price was 10.00 (set on 1 January).
    expect(history.yearOnYear).toEqual({ from: 10_00, to: 11_00, percent: 10 });
  });

  it('shows no year-on-year change before the record is a year old, rather than guess', () => {
    const history = priceHistory({
      createdAt: at('2026-12-01'),
      now: NOW,
      edits: [edit('2027-01-01', 9_99, 11_99)],
    });

    expect(history.prices).toHaveLength(2);
    expect(history.yearOnYear).toBeUndefined();
  });

  it('says a price that did not change did not change', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-09-01', 10_00, 10_00)],
    });

    expect(history.prices).toEqual([{ since: CREATED, minorUnits: 10_00 }]);
    expect(history.yearOnYear).toEqual({ from: 10_00, to: 10_00, percent: 0 });
  });

  it('counts a price that was only first set as the price, not as a change', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-04-01', null, 9_99)],
    });

    expect(history.prices).toEqual([{ since: at('2026-04-01'), minorUnits: 9_99 }]);
    expect(history.yearOnYear).toBeUndefined();
  });

  it('starts again after the price was taken away', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-05-01', 9_99, null), edit('2026-08-01', null, 14_99)],
    });

    expect(history.prices.map(({ minorUnits }) => minorUnits)).toEqual([9_99, 14_99]);
    expect(history.yearOnYear).toEqual({ from: 9_99, to: 14_99, percent: 50.1 });
  });

  it('shows no year-on-year change while there is no price', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-05-01', 9_99, null)],
    });

    expect(history.prices).toEqual([{ since: CREATED, minorUnits: 9_99 }]);
    expect(history.yearOnYear).toBeUndefined();
  });

  it('rounds the percentage to one decimal place', () => {
    const history = priceHistory({
      createdAt: CREATED,
      now: NOW,
      edits: [edit('2026-09-01', 7_00, 8_00)],
    });

    expect(history.yearOnYear?.percent).toBe(14.3);
  });
});
