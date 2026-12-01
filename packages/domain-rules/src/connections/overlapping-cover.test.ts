import { describe, expect, it } from 'vitest';
import type { CoverLink } from './cover-link.js';
import { overlappingCover } from './overlapping-cover.js';

const covers = (policy: string, covered: string): CoverLink => ({
  fromRecordId: policy,
  toRecordId: covered,
  relationship: 'covers',
});
const inForce = (...policyIds: string[]) => new Set(policyIds);

describe('overlapping cover on an item', () => {
  it('names the policies when two cover the same item', () => {
    const links = [covers('policy-a', 'car'), covers('policy-b', 'car')];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a', 'policy-b') }),
    ).toEqual(['policy-a', 'policy-b']);
  });

  it('is nothing for one policy', () => {
    const links = [covers('policy-a', 'car')];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a') }),
    ).toEqual([]);
  });

  it('counts one policy once, however many times it was linked', () => {
    const links = [covers('policy-a', 'car'), covers('policy-a', 'car')];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a') }),
    ).toEqual([]);
  });

  it('does not overlap with a policy that is no longer in force', () => {
    const links = [covers('policy-a', 'car'), covers('old-policy', 'car')];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a') }),
    ).toEqual([]);
  });

  it('counts only policies that cover this item, not others', () => {
    const links = [covers('policy-a', 'car'), covers('policy-b', 'bike')];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a', 'policy-b') }),
    ).toEqual([]);
  });

  it('does not stretch to cover that is only possible through a property', () => {
    const links = [
      covers('policy-a', 'car'),
      covers('policy-b', 'garage'),
      { fromRecordId: 'car', toRecordId: 'garage', relationship: 'located_at' },
    ] satisfies CoverLink[];

    expect(
      overlappingCover({ itemId: 'car', links, policiesInForce: inForce('policy-a', 'policy-b') }),
    ).toEqual([]);
  });
});
