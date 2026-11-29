import type { LinkView, Relationship } from '@omniva/schemas';
import { useTranslations } from 'next-intl';

/**
 * The words for a Relationship from one side: "covers" on the policy, "covered by" on the car
 * it covers. Both sides read the same Link.
 */
export function useRelationshipWords() {
  const t = useTranslations('links.relationship');
  return (relationship: Relationship, direction: LinkView['direction']): string =>
    t(`${relationship}.${direction === 'outgoing' ? 'forward' : 'inverse'}`);
}
