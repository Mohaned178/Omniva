import { collectKeyDates, outcomeOfPassing } from '@omniva/domain-rules';
import type { CalendarDate, LifecycleState, TypeDefinition } from '@omniva/schemas';
import type { KeptRecurrence } from '../recurrence/kept-recurrence.js';
import { passingOfKeyDate, repeatsOnItsOwnOf } from './key-date-collection.js';

/** What of a record being saved decides whether a Key date of it has already expired it. */
interface SavedRecord {
  readonly type: TypeDefinition;
  readonly fields: Readonly<Record<string, string | number>>;
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
  readonly recurrence: KeptRecurrence | undefined;
  /** Today in the workspace's own time zone. */
  readonly today: CalendarDate;
}

/**
 * The lifecycle state a record is saved in: Expired when a Key date whose passing expires it
 * (GLOSSARY.md, Expired) is already past, by the same rules the worker applies to a date that
 * passes later (`outcomeOfPassing`), so a record saved with a past expiry is not shown valid
 * until the worker next runs.
 */
export function lifecycleOnSavedDates(record: SavedRecord): LifecycleState | null {
  const { type, fields, lifecycleState, today } = record;
  const hasExpired = collectKeyDates(type.keyDateFields, fields).some((keyDate) => {
    if (keyDate.precision === 'missing') return false;
    const repeats = repeatsOnItsOwnOf(keyDate.field, record);
    const passing = passingOfKeyDate(keyDate.field, repeats, record);
    return (
      passing === 'expiry' &&
      outcomeOfPassing({
        passing,
        keyDate: { precision: keyDate.precision, day: keyDate.day },
        today,
      }) !== undefined
    );
  });
  return hasExpired ? 'expired' : lifecycleState;
}
