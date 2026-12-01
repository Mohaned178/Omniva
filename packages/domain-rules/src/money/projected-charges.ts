import type { CalendarDate, LifecycleState } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { keyDateOccurrencesWithin } from '../recurrence/key-date-occurrences-within.js';
import type { DayWindow, Recurrence } from '../recurrence/occurrences.js';
import type { Money } from './money.js';

/**
 * What an Obligation needs to project its costs: what one cycle costs, the Key date that
 * repeats and how, and the last day it runs when it has one, such as a loan's final payment.
 * Anything it does not know is left out.
 */
export interface ChargingObligation {
  readonly lifecycleState?: LifecycleState;
  readonly cost?: Money;
  /** The next occurrence of the Key date that repeats. */
  readonly nextOn?: CalendarDate;
  readonly recurrence?: Recurrence;
  readonly endsOn?: CalendarDate;
}

/** One cycle's charge (GLOSSARY.md, Projected money record), dated by the cycle's day. */
export interface ProjectedCharge {
  readonly on: CalendarDate;
  readonly money: Money;
}

/** An Obligation stops charging only once the user confirms it ended or it expired. */
const NO_LONGER_CHARGING: readonly (LifecycleState | undefined)[] = ['ended', 'expired'];

/**
 * The projected Money records of an Obligation in the window, earliest first: one charge for
 * each cycle, up to and including the day it ends. Nothing is ever marked paid (ADR 0003).
 */
export function projectedCharges(
  obligation: ChargingObligation,
  window: DayWindow,
): readonly ProjectedCharge[] {
  const { cost, nextOn, recurrence, endsOn, lifecycleState } = obligation;
  if (cost === undefined || nextOn === undefined) return [];
  if (NO_LONGER_CHARGING.includes(lifecycleState)) return [];
  return keyDateOccurrencesWithin(
    { day: nextOn, ...(recurrence !== undefined && { recurrence }) },
    window,
  )
    .filter((day) => endsOn === undefined || dayNumberOf(day) <= dayNumberOf(endsOn))
    .map((on) => ({ on, money: cost }));
}
