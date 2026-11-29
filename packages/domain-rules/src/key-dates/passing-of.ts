import type { Block, LifecycleState } from '@omniva/domain-types';
import { repeatsOnItsOwn } from '../recurrence/repeats-on-its-own.js';

/**
 * What Omniva does once a Key date has passed: move a recurring Event on to its next
 * occurrence, roll an auto-renewing renewal forward (GLOSSARY.md, Auto-roll), or expire the
 * record of an action-required renewal (GLOSSARY.md, Expired).
 */
export type KeyDatePassing = 'next_occurrence' | 'auto_roll' | 'expiry';

/** The part a Key date plays for its Type: the date that repeats, or the date it expires on. */
export type KeyDateRole = 'recurring' | 'expiry';

export interface PassingSources {
  readonly block: Block;
  /** Undefined when the Key date is neither the Type's recurring date nor its expiry. */
  readonly role: KeyDateRole | undefined;
  readonly lifecycleState: LifecycleState | undefined;
  readonly isArchived: boolean;
  readonly hasRecurrence: boolean;
  /** Only an Obligation can be auto-renewing (GLOSSARY.md). */
  readonly isAutoRenewing: boolean;
}

/**
 * What happens to the record when this Key date passes, if anything. Only an active
 * Obligation's renewal rolls or expires: one the user is cancelling, has ended or that has
 * expired already is left for the user (ask, never assume). A recurring Task stays due until it
 * is done, and an archived record is put away, so Omniva leaves both alone.
 */
export function passingOf(sources: PassingSources): KeyDatePassing | undefined {
  if (sources.isArchived || sources.role === undefined) return undefined;
  switch (sources.block) {
    case 'obligation':
      return renewalPassingOf(sources);
    case 'document':
      return sources.role === 'expiry' && sources.lifecycleState === 'valid' ? 'expiry' : undefined;
    case 'event':
      return sources.role === 'recurring' && sources.hasRecurrence ? 'next_occurrence' : undefined;
    case 'task':
    case 'item':
    case 'money_record':
    case 'person':
    case 'note':
    case 'plan':
    case 'measurement':
      return undefined;
    default: {
      const unknownBlock: never = sources.block;
      throw new Error(`Unknown building block: ${String(unknownBlock)}`);
    }
  }
}

/** An auto-renewing renewal rolls forward; every other one needs the user's new date. */
function renewalPassingOf({
  block,
  role,
  lifecycleState,
  hasRecurrence,
  isAutoRenewing,
}: PassingSources): KeyDatePassing | undefined {
  if (role !== 'recurring' || lifecycleState !== 'active') return undefined;
  return hasRecurrence && repeatsOnItsOwn({ block, isAutoRenewing }) ? 'auto_roll' : 'expiry';
}
