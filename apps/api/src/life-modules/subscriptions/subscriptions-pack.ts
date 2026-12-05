import type { TypeDefinition } from '@omniva/schemas';
import { ANNUAL_RENEWAL_REMINDER_DAYS, FREE_TRIAL_REMINDER_DAYS } from '../reminder-leads.js';

/**
 * An Obligation that renews on `renewsOn` and repeats by its cycle. Its default reminder is for
 * an annual renewal; a record given a shorter cycle (a monthly subscription) loses the ones
 * that no longer fit, so it has none.
 */
function renewingObligation(key: string, extraFields: TypeDefinition['fields']): TypeDefinition {
  return {
    key,
    block: 'obligation',
    homeModule: 'subscriptions',
    alsoShownIn: ['finance'],
    fields: [
      ...extraFields,
      { key: 'cost', kind: 'number' },
      { key: 'currency', kind: 'text' },
      // What the user knows about stopping it, shown when they start a cancellation (spec H3 105).
      { key: 'howToCancel', kind: 'text' },
      { key: 'startedOn', kind: 'date' },
      { key: 'renewsOn', kind: 'date' },
    ],
    moneyFields: [{ amountField: 'cost', currencyField: 'currency' }],
    cycleCost: { amountField: 'cost' },
    keyDateFields: ['renewsOn'],
    recurringKeyDateField: 'renewsOn',
    defaultReminderRules: [{ keyDateField: 'renewsOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS }],
    dateOrder: [{ earlier: 'startedOn', later: 'renewsOn' }],
  };
}

/** A trial that turns into a paid Subscription unless cancelled: it has an end, not a cycle. */
const FREE_TRIAL: TypeDefinition = {
  key: 'free_trial',
  block: 'obligation',
  homeModule: 'subscriptions',
  alsoShownIn: ['finance'],
  fields: [
    { key: 'service', kind: 'text' },
    // A trial is cancelled the same way, before it turns into a charge (spec H3 105).
    { key: 'howToCancel', kind: 'text' },
    { key: 'startedOn', kind: 'date' },
    { key: 'trialEndsOn', kind: 'date' },
  ],
  keyDateFields: ['trialEndsOn'],
  defaultReminderRules: [{ keyDateField: 'trialEndsOn', daysBefore: FREE_TRIAL_REMINDER_DAYS }],
  dateOrder: [{ earlier: 'startedOn', later: 'trialEndsOn' }],
};

/** Subscriptions & Services: the built-in Types whose home it is (ADR 0007). */
export const SUBSCRIPTIONS_PACK: readonly TypeDefinition[] = [
  renewingObligation('subscription', [{ key: 'provider', kind: 'text' }]),
  renewingObligation('insurance_policy', [
    { key: 'insurer', kind: 'text' },
    { key: 'policyNumber', kind: 'text', isSensitive: true },
  ]),
  renewingObligation('membership', [
    { key: 'organisation', kind: 'text' },
    { key: 'membershipNumber', kind: 'text' },
  ]),
  renewingObligation('service_contract', [{ key: 'provider', kind: 'text' }]),
  FREE_TRIAL,
];
