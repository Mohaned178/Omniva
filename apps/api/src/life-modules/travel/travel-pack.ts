import type { TypeDefinition } from '@omniva/schemas';
import { DAY_BEFORE_REMINDER_DAYS, TRIP_REMINDER_DAYS } from '../reminder-leads.js';

/** A time-bound situation that groups bookings and documents: a Plan. */
const TRIP: TypeDefinition = {
  key: 'trip',
  block: 'plan',
  homeModule: 'travel',
  fields: [
    { key: 'destination', kind: 'text' },
    { key: 'startsOn', kind: 'date' },
    { key: 'endsOn', kind: 'date' },
    // Months after the trip that a traveller's Identity document must still be valid; absent
    // means the default (spec H7 119).
    { key: 'validityMarginMonths', kind: 'number' },
  ],
  keyDateFields: ['startsOn', 'endsOn'],
  defaultReminderRules: [{ keyDateField: 'startsOn', daysBefore: TRIP_REMINDER_DAYS }],
  dateOrder: [{ earlier: 'startsOn', later: 'endsOn' }],
};

/** A flight, stay or ticket: an Event that starts at a time in its own zone. */
const BOOKING: TypeDefinition = {
  key: 'booking',
  block: 'event',
  homeModule: 'travel',
  fields: [
    { key: 'provider', kind: 'text' },
    { key: 'confirmationNumber', kind: 'text' },
    { key: 'startsAt', kind: 'datetime' },
  ],
  keyDateFields: ['startsAt'],
  defaultReminderRules: [{ keyDateField: 'startsAt', daysBefore: DAY_BEFORE_REMINDER_DAYS }],
  dateOrder: [],
};

/** Travel (light): the built-in Types whose home it is (ADR 0007). */
export const TRAVEL_PACK: readonly TypeDefinition[] = [TRIP, BOOKING];
