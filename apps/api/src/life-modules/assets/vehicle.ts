import type { TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS } from '../reminder-leads.js';

/** A car, motorbike or other vehicle someone owns: an Item, at home in Assets & Possessions. */
export const VEHICLE: TypeDefinition = {
  key: 'vehicle',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'make', kind: 'text' },
    { key: 'model', kind: 'text' },
    { key: 'year', kind: 'number' },
    { key: 'registrationNumber', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
    { key: 'registrationExpiresOn', kind: 'date' },
    { key: 'inspectionDueOn', kind: 'date' },
  ],
  keyDateFields: ['registrationExpiresOn', 'inspectionDueOn'],
  defaultReminderRules: [
    { keyDateField: 'registrationExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    { keyDateField: 'inspectionDueOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [
    { earlier: 'purchasedOn', later: 'registrationExpiresOn' },
    { earlier: 'purchasedOn', later: 'inspectionDueOn' },
  ],
};
