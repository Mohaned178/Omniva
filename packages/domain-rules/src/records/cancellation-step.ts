import type { LifecycleState } from '@omniva/domain-types';

/** What the user does in a cancellation (GLOSSARY.md, Cancellation). */
export type CancellationStep = 'start' | 'confirm' | 'withdraw' | 'end';

/**
 * The state a cancellation step takes an Obligation to, or nothing when the step does not apply
 * to it, as when the record has no lifecycle at all. Starting only marks the Obligation ending; it is ended only by the user confirming,
 * and nothing Omniva does on its own ends it (ask, never assume).
 */
export function lifecycleAfterCancellationStep(
  state: LifecycleState | null,
  step: CancellationStep,
): LifecycleState | undefined {
  switch (step) {
    case 'start':
      return state === 'active' || state === 'expired' ? 'ending' : undefined;
    case 'confirm':
      return state === 'ending' ? 'ended' : undefined;
    case 'withdraw':
      return state === 'ending' ? 'active' : undefined;
    // The user says it has ended with no cancellation started here, as when asked on disposal.
    case 'end':
      return state === 'active' || state === 'ending' || state === 'expired' || state === 'ended'
        ? 'ended'
        : undefined;
    default: {
      const unknownStep: never = step;
      throw new Error(`Unknown cancellation step: ${String(unknownStep)}`);
    }
  }
}
