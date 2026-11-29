import type { Block, LifecycleState } from '@omniva/domain-types';
import { initialLifecycleState } from './initial-lifecycle-state.js';

/**
 * The lifecycle state once the user gives a record's renewal or expiry a new date: an expired
 * record is in use again, valid or active as its block starts (GLOSSARY.md, Expired). Any other
 * state is the user's to change, so it stays.
 */
export function lifecycleAfterNewDate(block: Block, state: LifecycleState): LifecycleState {
  if (state !== 'expired') return state;
  return initialLifecycleState(block) ?? state;
}
