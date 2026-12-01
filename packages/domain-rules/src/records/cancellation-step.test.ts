import { describe, expect, it } from 'vitest';
import { lifecycleAfterCancellationStep } from './cancellation-step.js';

describe('where a cancellation takes an Obligation', () => {
  it('starts on an active Obligation, which is then ending, never ended', () => {
    expect(lifecycleAfterCancellationStep('active', 'start')).toBe('ending');
  });

  it('starts on a renewal that expired without the user renewing it', () => {
    expect(lifecycleAfterCancellationStep('expired', 'start')).toBe('ending');
  });

  it('ends only once the user confirms it', () => {
    expect(lifecycleAfterCancellationStep('ending', 'confirm')).toBe('ended');
  });

  it('can be withdrawn, which puts the Obligation back in use', () => {
    expect(lifecycleAfterCancellationStep('ending', 'withdraw')).toBe('active');
  });

  it.each(['active', 'ended', 'expired'] as const)(
    'cannot be confirmed or withdrawn from %s',
    (state) => {
      expect(lifecycleAfterCancellationStep(state, 'confirm')).toBeUndefined();
      expect(lifecycleAfterCancellationStep(state, 'withdraw')).toBeUndefined();
    },
  );

  it.each(['ending', 'ended'] as const)('cannot be started from %s', (state) => {
    expect(lifecycleAfterCancellationStep(state, 'start')).toBeUndefined();
  });

  it('is nothing for a record with no lifecycle at all', () => {
    expect(lifecycleAfterCancellationStep(null, 'start')).toBeUndefined();
  });

  it('is nothing for a record whose building block has no such states', () => {
    expect(lifecycleAfterCancellationStep('valid', 'start')).toBeUndefined();
    expect(lifecycleAfterCancellationStep('open', 'confirm')).toBeUndefined();
  });
});

describe('where the user saying an Obligation has ended takes it', () => {
  it.each(['active', 'ending', 'expired'] as const)(
    'ends %s, because the user confirmed it, without a cancellation started first',
    (state) => {
      expect(lifecycleAfterCancellationStep(state, 'end')).toBe('ended');
    },
  );

  it('leaves an ended Obligation ended, so confirming twice is safe', () => {
    expect(lifecycleAfterCancellationStep('ended', 'end')).toBe('ended');
  });

  it('is nothing for records that have no such states', () => {
    expect(lifecycleAfterCancellationStep(null, 'end')).toBeUndefined();
    expect(lifecycleAfterCancellationStep('owned', 'end')).toBeUndefined();
  });
});
