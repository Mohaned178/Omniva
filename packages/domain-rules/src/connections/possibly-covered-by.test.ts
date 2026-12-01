import { describe, expect, it } from 'vitest';
import type { CoverLink } from './cover-link.js';
import { possiblyCoveredBy } from './possibly-covered-by.js';

const covers = (policy: string, covered: string): CoverLink => ({
  fromRecordId: policy,
  toRecordId: covered,
  relationship: 'covers',
});
const locatedAt = (item: string, property: string): CoverLink => ({
  fromRecordId: item,
  toRecordId: property,
  relationship: 'located_at',
});
const inForce = (...policyIds: string[]) => new Set(policyIds);

describe('what an item is possibly covered by', () => {
  it('names a policy that covers the property the item is located at, and the property it came through', () => {
    const links = [covers('home-policy', 'flat'), locatedAt('washer', 'flat')];

    expect(
      possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce('home-policy') }),
    ).toEqual([{ policyId: 'home-policy', propertyId: 'flat' }]);
  });

  it('says nothing for an item located nowhere', () => {
    const links = [covers('home-policy', 'flat')];

    expect(
      possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce('home-policy') }),
    ).toEqual([]);
  });

  it('says nothing when the property is covered by no policy', () => {
    const links = [locatedAt('washer', 'flat')];

    expect(possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce() })).toEqual([]);
  });

  it('ignores a policy that is no longer in force, as one that ended or was archived', () => {
    const links = [covers('old-policy', 'flat'), locatedAt('washer', 'flat')];

    expect(possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce() })).toEqual([]);
  });

  it('does not call cover possible when the policy covers the item itself', () => {
    const links = [
      covers('home-policy', 'flat'),
      covers('home-policy', 'washer'),
      locatedAt('washer', 'flat'),
    ];

    expect(
      possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce('home-policy') }),
    ).toEqual([]);
  });

  it('follows only the covers link of a policy, not other ways a record relates to the property', () => {
    const links = [
      { fromRecordId: 'home-policy', toRecordId: 'flat', relationship: 'related_to' },
      locatedAt('washer', 'flat'),
    ] satisfies CoverLink[];

    expect(
      possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce('home-policy') }),
    ).toEqual([]);
  });

  it('is not fooled by a link running the wrong way', () => {
    const links = [covers('flat', 'home-policy'), locatedAt('washer', 'flat')];

    expect(
      possiblyCoveredBy({ itemId: 'washer', links, policiesInForce: inForce('home-policy') }),
    ).toEqual([]);
  });

  it('names each policy once for each property, in the order the links were made', () => {
    const links = [
      covers('contents-policy', 'flat'),
      covers('building-policy', 'flat'),
      locatedAt('washer', 'flat'),
      covers('contents-policy', 'cabin'),
      locatedAt('washer', 'cabin'),
      covers('contents-policy', 'flat'),
    ];

    expect(
      possiblyCoveredBy({
        itemId: 'washer',
        links,
        policiesInForce: inForce('contents-policy', 'building-policy'),
      }),
    ).toEqual([
      { policyId: 'contents-policy', propertyId: 'flat' },
      { policyId: 'building-policy', propertyId: 'flat' },
      { policyId: 'contents-policy', propertyId: 'cabin' },
    ]);
  });
});
