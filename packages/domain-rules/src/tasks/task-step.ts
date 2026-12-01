import type { LifecycleState } from '@omniva/domain-types';

/**
 * The state marking a Task done takes it to, or nothing when it does not apply: only a Task,
 * open or done, has the state (GLOSSARY.md, Lifecycle state). Done again stays done.
 */
export function lifecycleAfterDone(state: LifecycleState | null): LifecycleState | undefined {
  return state === 'open' || state === 'done' ? 'done' : undefined;
}

/** The state reopening a Task takes it to, or nothing when it is not a Task. */
export function lifecycleAfterReopening(state: LifecycleState | null): LifecycleState | undefined {
  return state === 'open' || state === 'done' ? 'open' : undefined;
}
