import type { Block } from '@omniva/domain-types';

/**
 * Whether a recurring Key date's next occurrences come on their own. An Obligation that needs
 * the user to renew it has a cycle, but its next renewal is not real until the user enters it
 * (GLOSSARY.md, Action-required renewal), so Omniva never counts on it.
 */
export function repeatsOnItsOwn({
  block,
  isAutoRenewing,
}: {
  readonly block: Block;
  readonly isAutoRenewing: boolean;
}): boolean {
  return block !== 'obligation' || isAutoRenewing;
}
