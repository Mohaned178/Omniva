import type messages from '../../../messages/en.json';

/** What can bring a new user to Omniva: the Starting points of the First session (spec B20). */
import { STARTING_POINTS, type StartingPoint } from '@omniva/schemas';

export { STARTING_POINTS, type StartingPoint };

/** Whoever skips the question is helped as someone getting organized: the broadest start. */
export const DEFAULT_STARTING_POINT: StartingPoint = 'gettingOrganized';

/** Names a Prompt's words in the translation files, so a Prompt without words cannot be made. */
export type PromptId = keyof (typeof messages)['firstSession']['prompts'];

/** One Prompt: the Type it makes a record of, and the one Key date that matters for it. */
export interface PromptDefinition {
  readonly id: PromptId;
  readonly typeKey: string;
  readonly keyDateField: string;
  /** Asks whether it is charged every month or every year, so the reminder fits the cycle. */
  readonly asksCycle?: boolean;
}

/** A Prompt for a commitment that renews: the day it renews is the date that matters. */
function renewing(id: PromptId, typeKey: string): PromptDefinition {
  return { id, typeKey, keyDateField: 'renewsOn' };
}

/** A Prompt for a subscription: it also asks how often it is charged, month or year. */
function subscribed(id: PromptId): PromptDefinition {
  return { ...renewing(id, 'subscription'), asksCycle: true };
}

/** A Prompt for an identity document: the day it expires is the date that matters. */
function expiring(id: PromptId, typeKey: string): PromptDefinition {
  return { id, typeKey, keyDateField: 'expiresOn' };
}

const PASSPORT = expiring('passport', 'passport');
const DRIVING_LICENCE = expiring('drivingLicence', 'driving_licence');
const INSURANCE = renewing('insurance', 'insurance_policy');
const CAR: PromptDefinition = { id: 'car', typeKey: 'vehicle', keyDateField: 'inspectionDueOn' };

/**
 * The Prompts for each Starting point, 5–8 each (spec B21). A record that others are usually
 * connected to comes before them, so the question about the connection has something to offer
 * (spec B24): the car before its insurance. Every insurance Prompt can also offer "Me", who
 * every workspace has.
 */
export const PROMPTS_BY_STARTING_POINT: Readonly<
  Record<StartingPoint, readonly PromptDefinition[]>
> = {
  payingFor: [
    subscribed('streamingService'),
    subscribed('anotherSubscription'),
    INSURANCE,
    renewing('gymOrClub', 'membership'),
    { id: 'phoneOrInternet', typeKey: 'utility', keyDateField: 'nextBillOn' },
    { id: 'rentOrMortgage', typeKey: 'rent_or_mortgage', keyDateField: 'nextPaymentOn' },
  ],
  carAndThings: [
    CAR,
    renewing('carInsurance', 'insurance_policy'),
    DRIVING_LICENCE,
    { id: 'appliance', typeKey: 'appliance', keyDateField: 'warrantyExpiresOn' },
    { id: 'electronics', typeKey: 'electronics', keyDateField: 'warrantyExpiresOn' },
    renewing('homeInsurance', 'insurance_policy'),
  ],
  gettingOrganized: [
    PASSPORT,
    DRIVING_LICENCE,
    CAR,
    INSURANCE,
    subscribed('subscription'),
    { id: 'contract', typeKey: 'contract', keyDateField: 'endsOn' },
  ],
  trip: [
    { id: 'tripItself', typeKey: 'trip', keyDateField: 'startsOn' },
    PASSPORT,
    expiring('idCard', 'id_card'),
    renewing('travelInsurance', 'insurance_policy'),
    DRIVING_LICENCE,
    { id: 'beforeYouGo', typeKey: 'task', keyDateField: 'dueOn' },
  ],
};
