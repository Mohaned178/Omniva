import { describe, expect, it } from 'vitest';
import { lifecycleAfterDisposal } from './disposal-step.js';

describe('disposing of an Item', () => {
  it('makes an owned Item disposed', () => {
    expect(lifecycleAfterDisposal('owned')).toBe('disposed');
  });

  it('is refused for an Item already disposed, and for records that are not Items', () => {
    expect(lifecycleAfterDisposal('disposed')).toBeUndefined();
    expect(lifecycleAfterDisposal('active')).toBeUndefined();
    expect(lifecycleAfterDisposal(null)).toBeUndefined();
  });
});
