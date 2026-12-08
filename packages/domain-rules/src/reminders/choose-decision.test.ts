import type { CalendarDate } from '@omniva/domain-types';
import { describe, expect, it } from 'vitest';
import {
  chooseDecision,
  renewalDecisionWindowDays,
  type DecisionCandidate,
} from './choose-decision.js';
import { URGENT_WITHIN_DAYS } from './notice-to-deliver.js';

const day = (iso: string): CalendarDate => {
  const [year, month, dayOfMonth] = iso.split('-').map(Number);
  return { year, month, day: dayOfMonth } as CalendarDate;
};

const today = day('2026-12-06');

function candidate(
  kind: DecisionCandidate['kind'],
  recordId: string,
  date: string,
  reminderDaysBefore: readonly number[] = [],
): DecisionCandidate {
  return { kind, recordId, fieldKey: 'date', date: day(date), reminderDaysBefore };
}

describe('renewalDecisionWindowDays', () => {
  it('is the longest reminder lead, so a renewal is asked about once its reminder has come', () => {
    expect(renewalDecisionWindowDays([30, 7])).toBe(30);
  });

  it('is the urgent window for a renewal with no reminder, such as a monthly subscription', () => {
    expect(renewalDecisionWindowDays([])).toBe(URGENT_WITHIN_DAYS);
  });

  it('is never shorter than the urgent window, so a short lead still gives a week to decide', () => {
    expect(renewalDecisionWindowDays([3])).toBe(URGENT_WITHIN_DAYS);
  });
});

describe('chooseDecision', () => {
  it('is nothing when nothing needs the user to decide', () => {
    expect(chooseDecision<DecisionCandidate>([], today)).toBeUndefined();
  });

  it('asks about a renewal inside its window, and not one that is further off', () => {
    const near = candidate('renewal', 'netflix', '2026-12-09');
    const far = candidate('renewal', 'gym', '2027-02-01');
    expect(chooseDecision([far, near], today)).toBe(near);
    expect(chooseDecision([far], today)).toBeUndefined();
  });

  it('asks about a renewal on its own day, and not once it has passed', () => {
    const onTheDay = candidate('renewal', 'netflix', '2026-12-06');
    const passed = candidate('renewal', 'gym', '2026-12-05');
    expect(chooseDecision([onTheDay], today)).toBe(onTheDay);
    expect(chooseDecision([passed], today)).toBeUndefined();
  });

  it('counts a renewal as near for as long as its own reminder lead says', () => {
    const insurance = candidate('renewal', 'car', '2027-01-04', [30]);
    expect(chooseDecision([insurance], today)).toBe(insurance);
    expect(chooseDecision([candidate('renewal', 'car', '2027-01-06', [30])], today)).toBe(
      undefined,
    );
  });

  it('asks whether an ending commitment has ended once its date has come, not while it is ahead', () => {
    const waiting = candidate('ending', 'netflix', '2026-12-06');
    const ahead = candidate('ending', 'gym', '2026-12-08');
    expect(chooseDecision([waiting], today)).toBe(waiting);
    expect(chooseDecision([ahead], today)).toBeUndefined();
  });

  it('asks about an expired record whenever it expired, until the user gives the new date', () => {
    const passport = candidate('expired', 'passport', '2025-01-01');
    expect(chooseDecision([passport], today)).toBe(passport);
  });

  it('offers one decision at a time: the soonest date first', () => {
    const renewal = candidate('renewal', 'netflix', '2026-12-09');
    const expired = candidate('expired', 'passport', '2026-12-01');
    const ending = candidate('ending', 'gym', '2026-12-03');
    expect(chooseDecision([renewal, ending, expired], today)).toBe(expired);
    expect(chooseDecision([renewal, ending], today)).toBe(ending);
  });

  it('puts an expired record before an ending one and a renewal on the same day', () => {
    const renewal = candidate('renewal', 'a', '2026-12-06');
    const ending = candidate('ending', 'b', '2026-12-06');
    const expired = candidate('expired', 'c', '2026-12-06');
    expect(chooseDecision([renewal, ending, expired], today)).toBe(expired);
    expect(chooseDecision([renewal, ending], today)).toBe(ending);
  });

  it('breaks a tie by record, so the same one is chosen on every read', () => {
    const first = candidate('renewal', 'a-record', '2026-12-08');
    const second = candidate('renewal', 'b-record', '2026-12-08');
    expect(chooseDecision([second, first], today)).toBe(first);
    expect(chooseDecision([first, second], today)).toBe(first);
  });
});
