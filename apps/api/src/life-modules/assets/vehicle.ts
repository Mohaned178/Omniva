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
    { key: 'purchasePrice', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'registrationExpiresOn', kind: 'date' },
    { key: 'inspectionDueOn', kind: 'date' },
    { key: 'serviceDueOn', kind: 'date' },
    { key: 'warrantyExpiresOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'purchasePrice', currencyField: 'currency' }],
  purchasePriceField: 'purchasePrice',
  keyDateFields: ['registrationExpiresOn', 'inspectionDueOn', 'serviceDueOn', 'warrantyExpiresOn'],
  defaultReminderRules: [
    { keyDateField: 'registrationExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    { keyDateField: 'inspectionDueOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    { keyDateField: 'serviceDueOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    { keyDateField: 'warrantyExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [
    { earlier: 'purchasedOn', later: 'registrationExpiresOn' },
    { earlier: 'purchasedOn', later: 'inspectionDueOn' },
    { earlier: 'purchasedOn', later: 'warrantyExpiresOn' },
  ],
};
