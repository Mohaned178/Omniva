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

/** The Type of the work an Omniva user logs on an Item. */
export const MAINTENANCE_TYPE_KEY = 'maintenance';

/**
 * Work done to an Item (GLOSSARY.md, Maintenance): an Event that maintains it, made when the
 * user logs the work. Its day is a plain date, not a Key date: it is done, so nothing is due.
 */
const MAINTENANCE: TypeDefinition = {
  key: MAINTENANCE_TYPE_KEY,
  block: 'event',
  homeModule: 'assets',
  isMadeByOmniva: true,
  fields: [
    { key: 'kind', kind: 'text' },
    { key: 'doneOn', kind: 'date' },
    { key: 'details', kind: 'text' },
  ],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

/** The Type of what the user said when disposing of an Item. */
export const DISPOSAL_TYPE_KEY = 'disposal';

/**
 * How and when an Item left its owner's hands, and what it sold for (GLOSSARY.md, Disposal):
 * an Event made when the user disposes of the Item, linked to it. The Item keeps its own
 * fields, so any Item, a custom Type's included, can be disposed of.
 */
const DISPOSAL: TypeDefinition = {
  key: DISPOSAL_TYPE_KEY,
  block: 'event',
  homeModule: 'assets',
  isMadeByOmniva: true,
  fields: [
    { key: 'how', kind: 'text' },
    { key: 'disposedOn', kind: 'date' },
    { key: 'salePrice', kind: 'number' },
    { key: 'currency', kind: 'text' },
  ],
  moneyFields: [{ amountField: 'salePrice', currencyField: 'currency' }],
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
  MAINTENANCE,
  DISPOSAL,
];
