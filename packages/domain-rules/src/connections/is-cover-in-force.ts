import type { LifecycleState } from '@omniva/domain-types';

/**
 * Whether a policy still protects anything. One being cancelled does until the user confirms it
 * ended (ask, never assume); one that ended or expired, or was archived, does not, so it never
 * tells the user they may be covered.
 */
export function isCoverInForce(policy: {
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
}): boolean {
  if (policy.isArchived) return false;
  return policy.lifecycleState !== 'ended' && policy.lifecycleState !== 'expired';
}
