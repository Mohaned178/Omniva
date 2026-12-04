import { describe, expect, it } from 'vitest';
import {
  isQuietWeek,
  MAX_CONNECTION_SUGGESTIONS,
  MAX_ENTRIES_PER_SECTION,
} from './digest-contents.js';

const NOTHING = { comingUp: 0, decisions: 0, inboxCaptures: 0, suggestions: 0 };

describe('isQuietWeek', () => {
  it('is quiet when nothing is coming up, to decide, to sort or to connect', () => {
    expect(isQuietWeek(NOTHING)).toBe(true);
  });

  it.each(['comingUp', 'decisions', 'inboxCaptures', 'suggestions'] as const)(
    'is not quiet when %s has something',
    (section) => {
      expect(isQuietWeek({ ...NOTHING, [section]: 1 })).toBe(false);
    },
  );
});

describe('the digest’s limits', () => {
  it('offers at most two connection suggestions, and keeps each list short enough to read', () => {
    expect(MAX_CONNECTION_SUGGESTIONS).toBe(2);
    expect(MAX_ENTRIES_PER_SECTION).toBeGreaterThan(MAX_CONNECTION_SUGGESTIONS);
  });
});
