import type { LifecycleState } from '@omniva/domain-types';

/**
 * The state disposing of an Item takes it to, or nothing when it does not apply: only an
 * owned Item can be disposed of, once (GLOSSARY.md, Disposal).
 */
export function lifecycleAfterDisposal(state: LifecycleState | null): LifecycleState | undefined {
  return state === 'owned' ? 'disposed' : undefined;
}
