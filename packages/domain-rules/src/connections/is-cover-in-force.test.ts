import { describe, expect, it } from 'vitest';
import { isCoverInForce } from './is-cover-in-force.js';

describe('whether a policy still gives cover', () => {
  it.each(['active', 'ending'] as const)(
    'does while it is %s, as a cancellation is not yet confirmed',
    (state) => {
      expect(isCoverInForce({ lifecycleState: state, isArchived: false })).toBe(true);
    },
  );

  it.each(['ended', 'expired'] as const)('does not once it has %s', (state) => {
    expect(isCoverInForce({ lifecycleState: state, isArchived: false })).toBe(false);
  });

  it('does not once archived', () => {
    expect(isCoverInForce({ lifecycleState: 'active', isArchived: true })).toBe(false);
  });

  it('does for a policy with no lifecycle at all', () => {
    expect(isCoverInForce({ lifecycleState: null, isArchived: false })).toBe(true);
  });
});
