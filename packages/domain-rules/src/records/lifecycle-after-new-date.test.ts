import { describe, expect, it } from 'vitest';
import { lifecycleAfterNewDate } from './lifecycle-after-new-date.js';

describe('the lifecycle state once a renewal or expiry is given a new date', () => {
  it('brings an expired Document or Obligation back into use', () => {
    expect(lifecycleAfterNewDate('document', 'expired')).toBe('valid');
    expect(lifecycleAfterNewDate('obligation', 'expired')).toBe('active');
  });

  it('leaves any other state as it was, an ended commitment included', () => {
    expect(lifecycleAfterNewDate('obligation', 'ending')).toBe('ending');
    expect(lifecycleAfterNewDate('obligation', 'ended')).toBe('ended');
    expect(lifecycleAfterNewDate('document', 'valid')).toBe('valid');
  });
});
