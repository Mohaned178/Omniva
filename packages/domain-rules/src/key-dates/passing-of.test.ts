import { describe, expect, it } from 'vitest';
import { passingOf, type PassingSources } from './passing-of.js';

const ACTIVE_SUBSCRIPTION: PassingSources = {
  block: 'obligation',
  role: 'recurring',
  lifecycleState: 'active',
  isArchived: false,
  hasRecurrence: true,
  isAutoRenewing: true,
};

describe('what happens when a Key date passes', () => {
  it('rolls an auto-renewing commitment forward', () => {
    expect(passingOf(ACTIVE_SUBSCRIPTION)).toBe('auto_roll');
  });

  it('expires a commitment that needs the user to renew it, with a cycle or without', () => {
    expect(passingOf({ ...ACTIVE_SUBSCRIPTION, isAutoRenewing: false })).toBe('expiry');
    expect(passingOf({ ...ACTIVE_SUBSCRIPTION, hasRecurrence: false, isAutoRenewing: false })).toBe(
      'expiry',
    );
  });

  it('neither rolls nor expires a commitment being cancelled, ended or expired already', () => {
    for (const lifecycleState of ['ending', 'ended', 'expired'] as const) {
      expect(passingOf({ ...ACTIVE_SUBSCRIPTION, lifecycleState }), lifecycleState).toBeUndefined();
    }
  });

  it('expires a valid document on its expiry, and only then', () => {
    const passport: PassingSources = {
      block: 'document',
      role: 'expiry',
      lifecycleState: 'valid',
      isArchived: false,
      hasRecurrence: false,
      isAutoRenewing: false,
    };

    expect(passingOf(passport)).toBe('expiry');
    expect(passingOf({ ...passport, lifecycleState: 'expired' })).toBeUndefined();
    expect(passingOf({ ...passport, role: undefined })).toBeUndefined();
  });

  it('moves a recurring Event on to its next occurrence, and leaves a one-off Event be', () => {
    const birthday: PassingSources = {
      block: 'event',
      role: 'recurring',
      lifecycleState: undefined,
      isArchived: false,
      hasRecurrence: true,
      isAutoRenewing: false,
    };

    expect(passingOf(birthday)).toBe('next_occurrence');
    expect(passingOf({ ...birthday, hasRecurrence: false })).toBeUndefined();
  });

  it('leaves a recurring Task due until it is done', () => {
    expect(
      passingOf({
        block: 'task',
        role: 'recurring',
        lifecycleState: 'open',
        isArchived: false,
        hasRecurrence: true,
        isAutoRenewing: false,
      }),
    ).toBeUndefined();
  });

  it('does nothing to an archived record, or to a date that is neither its renewal nor its expiry', () => {
    expect(passingOf({ ...ACTIVE_SUBSCRIPTION, isArchived: true })).toBeUndefined();
    expect(passingOf({ ...ACTIVE_SUBSCRIPTION, role: undefined })).toBeUndefined();
    expect(
      passingOf({
        block: 'item',
        role: undefined,
        lifecycleState: 'owned',
        isArchived: false,
        hasRecurrence: false,
        isAutoRenewing: false,
      }),
    ).toBeUndefined();
  });
});
