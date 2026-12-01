import type { TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS, PAYMENT_REMINDER_DAYS } from '../reminder-leads.js';

/** What was spent, once: a Money record, entered by the user. */
const COST: TypeDefinition = {
  key: 'cost',
  block: 'money_record',
  homeModule: 'finance',
  fields: [
    { key: 'amount', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'spentOn', kind: 'date' },
    { key: 'category', kind: 'text' },
  ],
  moneyFields: [{ amountField: 'amount', currencyField: 'currency' }],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

/** Money owed over time: an Obligation with a payment that repeats and an end date. */
const LOAN: TypeDefinition = {
  key: 'loan',
  block: 'obligation',
  homeModule: 'finance',
  fields: [
    { key: 'lender', kind: 'text' },
    { key: 'amount', kind: 'number' },
    { key: 'monthlyPayment', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'startedOn', kind: 'date' },
    { key: 'nextPaymentOn', kind: 'date' },
    { key: 'endsOn', kind: 'date' },
  ],
  // The principal is money owed, not a cost: only each payment counts towards what the loan costs.
  moneyFields: [
    { amountField: 'amount', currencyField: 'currency' },
    { amountField: 'monthlyPayment', currencyField: 'currency' },
  ],
  cycleCost: { amountField: 'monthlyPayment', endsOnField: 'endsOn' },
  keyDateFields: ['nextPaymentOn', 'endsOn'],
  recurringKeyDateField: 'nextPaymentOn',
  defaultReminderRules: [
    { keyDateField: 'nextPaymentOn', daysBefore: PAYMENT_REMINDER_DAYS },
    { keyDateField: 'endsOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS },
  ],
  dateOrder: [{ earlier: 'startedOn', later: 'endsOn' }],
};

const BILL: TypeDefinition = {
  key: 'bill',
  block: 'obligation',
  homeModule: 'finance',
  fields: [
    { key: 'biller', kind: 'text' },
    { key: 'amount', kind: 'number' },
    { key: 'currency', kind: 'text' },
    { key: 'dueOn', kind: 'date' },
  ],
  moneyFields: [{ amountField: 'amount', currencyField: 'currency' }],
  cycleCost: { amountField: 'amount' },
  keyDateFields: ['dueOn'],
  recurringKeyDateField: 'dueOn',
  defaultReminderRules: [{ keyDateField: 'dueOn', daysBefore: PAYMENT_REMINDER_DAYS }],
  dateOrder: [],
};

/** Finance (light): the built-in Types whose home it is (ADR 0007). */
export const FINANCE_PACK: readonly TypeDefinition[] = [COST, LOAN, BILL];
