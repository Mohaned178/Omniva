import { describe, expect, it } from 'vitest';
import { repeatsOnItsOwn } from './repeats-on-its-own.js';

describe('whether a recurring Key date’s occurrences come on their own', () => {
  it('they do for an Event, a Task and an auto-renewing Obligation', () => {
    expect(repeatsOnItsOwn({ block: 'event', isAutoRenewing: false })).toBe(true);
    expect(repeatsOnItsOwn({ block: 'task', isAutoRenewing: false })).toBe(true);
    expect(repeatsOnItsOwn({ block: 'obligation', isAutoRenewing: true })).toBe(true);
  });

  it('they do not for an Obligation that needs the user to renew it', () => {
    expect(repeatsOnItsOwn({ block: 'obligation', isAutoRenewing: false })).toBe(false);
  });
});
