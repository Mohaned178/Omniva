import type { TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS, PAYMENT_REMINDER_DAYS } from '../reminder-leads.js';

const PROPERTY: TypeDefinition = {
  key: 'property',
  block: 'item',
  homeModule: 'home',
  fields: [
    { key: 'address', kind: 'text' },
    { key: 'areaInSquareMetres', kind: 'number' },
    { key: 'purchasedOn', kind: 'date' },
  ],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

/** What is paid for a home each period: its payment repeats, and it may end on a date. */
const RENT_OR_MORTGAGE: TypeDefinition = {
  key: 'rent_or_mortgage',
  block: 'obligation',
  homeModule: 'home',
  alsoShownIn: ['finance'],
  fields: [
    { key: 'landlordOrLender', kind: 'text' },
    { key: 'monthlyPayment', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'startedOn', kind: 'date' },
    { key: 'nextPaymentOn', kind: 'date' },
    { key: 'endsOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'monthlyPayment', currencyField: 'currency' }],
  cycleCost: { amountField: 'monthlyPayment', endsOnField: 'endsOn' },
  keyDateFields: ['nextPaymentOn', 'endsOn'],
  recurringKeyDateField: 'nextPaymentOn',
  defaultReminderRules: [
    { keyDateField: 'nextPaymentOn', daysBefore: PAYMENT_REMINDER_DAYS },
    { keyDateField: 'endsOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [{ earlier: 'startedOn', later: 'endsOn' }],
};

/** Electricity, water, internet and the like: billed on a cycle. */
const UTILITY: TypeDefinition = {
  key: 'utility',
  block: 'obligation',
  homeModule: 'home',
  alsoShownIn: ['finance'],
  fields: [
    { key: 'provider', kind: 'text' },
    { key: 'accountNumber', kind: 'text' },
    { key: 'amount', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'nextBillOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'amount', currencyField: 'currency' }],
  cycleCost: { amountField: 'amount' },
  keyDateFields: ['nextBillOn'],
  recurringKeyDateField: 'nextBillOn',
  defaultReminderRules: [{ keyDateField: 'nextBillOn', daysBefore: PAYMENT_REMINDER_DAYS }],
  dateOrder: [],
};

/** Home (light): the built-in Types whose home it is (ADR 0007). */
export const HOME_PACK: readonly TypeDefinition[] = [PROPERTY, RENT_OR_MORTGAGE, UTILITY];
