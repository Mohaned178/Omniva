import type { MoneyField, TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS } from '../reminder-leads.js';
import { VEHICLE } from './vehicle.js';

/** The price someone paid for a possession and the currency they paid in: one money field (ADR 0007). */
const PRICE_PAID_FIELDS = [
  { key: 'purchasePrice', kind: 'number' },
  { key: 'currency', kind: 'text' },
] as const;
const PRICE_PAID: MoneyField = { amountField: 'purchasePrice', currencyField: 'currency' };

/** A gadget with a make, a serial number, a price and a warranty that runs out. */
const ELECTRONICS: TypeDefinition = {
  key: 'electronics',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'brand', kind: 'text' },
    { key: 'model', kind: 'text' },
    { key: 'serialNumber', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
    ...PRICE_PAID_FIELDS,
    { key: 'warrantyExpiresOn', kind: 'date' },
  ],
  moneyFields: [PRICE_PAID],
  purchasePriceField: PRICE_PAID.amountField,
  keyDateFields: ['warrantyExpiresOn'],
  defaultReminderRules: [
    { keyDateField: 'warrantyExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [{ earlier: 'purchasedOn', later: 'warrantyExpiresOn' }],
};

/**
 * A household appliance: like Electronics, plus the one day its next service is due. It is a
 * single date, not a maintenance schedule, which the spec has out of scope.
 */
const APPLIANCE: TypeDefinition = {
  key: 'appliance',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'brand', kind: 'text' },
    { key: 'model', kind: 'text' },
    { key: 'serialNumber', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
    ...PRICE_PAID_FIELDS,
    { key: 'warrantyExpiresOn', kind: 'date' },
    { key: 'serviceDueOn', kind: 'date' },
  ],
  moneyFields: [PRICE_PAID],
  purchasePriceField: PRICE_PAID.amountField,
  keyDateFields: ['warrantyExpiresOn', 'serviceDueOn'],
  defaultReminderRules: [
    { keyDateField: 'warrantyExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
    { keyDateField: 'serviceDueOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [
    { earlier: 'purchasedOn', later: 'warrantyExpiresOn' },
    { earlier: 'purchasedOn', later: 'serviceDueOn' },
  ],
};

/** A piece of furniture, with a price and a warranty that runs out, as Electronics has. */
const FURNITURE: TypeDefinition = {
  key: 'furniture',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'description', kind: 'text' },
    { key: 'room', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
    ...PRICE_PAID_FIELDS,
    { key: 'warrantyExpiresOn', kind: 'date' },
  ],
  moneyFields: [PRICE_PAID],
  purchasePriceField: PRICE_PAID.amountField,
  keyDateFields: ['warrantyExpiresOn'],
  defaultReminderRules: [
    { keyDateField: 'warrantyExpiresOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [{ earlier: 'purchasedOn', later: 'warrantyExpiresOn' }],
};

/** Something valuable: its estimated worth, and the day its next valuation is due for insurance. */
const VALUABLE: TypeDefinition = {
  key: 'valuable',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { key: 'description', kind: 'text' },
    { key: 'estimatedValue', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'purchasedOn', kind: 'date' },
    { key: 'valuationDueOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'estimatedValue', currencyField: 'currency' }],
  keyDateFields: ['valuationDueOn'],
  defaultReminderRules: [
    { keyDateField: 'valuationDueOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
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
  ELECTRONICS,
  APPLIANCE,
  FURNITURE,
  VALUABLE,
  MAINTENANCE,
  DISPOSAL,
];
