import type { TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS } from '../reminder-leads.js';
import { VEHICLE } from './vehicle.js';

/** An appliance or gadget with a make, a serial number and a warranty that runs out. */
function warrantedItem(key: string): TypeDefinition {
  return {
    key,
    block: 'item',
    homeModule: 'assets',
    fields: [
      { key: 'brand', kind: 'text' },
      { key: 'model', kind: 'text' },
      { key: 'serialNumber', kind: 'text' },
      { key: 'purchasedOn', kind: 'date' },
      { key: 'warrantyExpiresOn', kind: 'date' },
    ],
    keyDateFields: ['warrantyExpiresOn'],
    defaultReminderRules: [
      { keyDateField: 'warrantyExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    ],
    dateOrder: [{ earlier: 'purchasedOn', later: 'warrantyExpiresOn' }],
  };
}

const FURNITURE: TypeDefinition = {
  key: 'furniture',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'description', kind: 'text' },
    { key: 'room', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
  ],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

const VALUABLE: TypeDefinition = {
  key: 'valuable',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'description', kind: 'text' },
    { key: 'estimatedValue', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'estimatedValue', currencyField: 'currency' }],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

/** Assets & Possessions: the built-in Types whose home it is (ADR 0007). */
export const ASSETS_PACK: readonly TypeDefinition[] = [
  VEHICLE,
  warrantedItem('electronics'),
  warrantedItem('appliance'),
  FURNITURE,
  VALUABLE,
];
