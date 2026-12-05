/** What can bring a new user to Omniva: the Starting points of the First session (spec B20). */
export const STARTING_POINTS = ['payingFor', 'carAndThings', 'gettingOrganized', 'trip'] as const;
export type StartingPoint = (typeof STARTING_POINTS)[number];

/** Whoever skips the question is helped as someone getting organized: the broadest start. */
export const DEFAULT_STARTING_POINT: StartingPoint = 'gettingOrganized';

/** One Prompt: the Type it makes a record of, and the one Key date that matters for it. */
export interface PromptDefinition {
  /** Names the Prompt's words in the translation files (`firstSession.prompts.<id>`). */
  readonly id: string;
  readonly typeKey: string;
  readonly keyDateField: string;
}

const PASSPORT: PromptDefinition = {
  id: 'passport',
  typeKey: 'passport',
  keyDateField: 'expiresOn',
};
const DRIVING_LICENCE: PromptDefinition = {
  id: 'drivingLicence',
  typeKey: 'driving_licence',
  keyDateField: 'expiresOn',
};
const CAR: PromptDefinition = { id: 'car', typeKey: 'vehicle', keyDateField: 'inspectionDueOn' };
const INSURANCE: PromptDefinition = {
  id: 'insurance',
  typeKey: 'insurance_policy',
  keyDateField: 'renewsOn',
};
const SUBSCRIPTION: PromptDefinition = {
  id: 'subscription',
  typeKey: 'subscription',
  keyDateField: 'renewsOn',
};

/**
 * The Prompts for each Starting point, 5–8 each (spec B21). A record that others are usually
 * connected to comes before them, so the question about the connection has something to offer
 * (spec B24): the car before its insurance.
 */
export const PROMPTS_BY_STARTING_POINT: Readonly<
  Record<StartingPoint, readonly PromptDefinition[]>
> = {
  payingFor: [
    { id: 'streamingService', typeKey: 'subscription', keyDateField: 'renewsOn' },
    { id: 'anotherSubscription', typeKey: 'subscription', keyDateField: 'renewsOn' },
    INSURANCE,
    { id: 'gymOrClub', typeKey: 'membership', keyDateField: 'renewsOn' },
    { id: 'phoneOrInternet', typeKey: 'utility', keyDateField: 'nextBillOn' },
    { id: 'rentOrMortgage', typeKey: 'rent_or_mortgage', keyDateField: 'nextPaymentOn' },
  ],
  carAndThings: [
    CAR,
    { id: 'carInsurance', typeKey: 'insurance_policy', keyDateField: 'renewsOn' },
    DRIVING_LICENCE,
    { id: 'appliance', typeKey: 'appliance', keyDateField: 'warrantyExpiresOn' },
    { id: 'electronics', typeKey: 'electronics', keyDateField: 'warrantyExpiresOn' },
    { id: 'homeInsurance', typeKey: 'insurance_policy', keyDateField: 'renewsOn' },
  ],
  gettingOrganized: [
    PASSPORT,
    DRIVING_LICENCE,
    CAR,
    INSURANCE,
    SUBSCRIPTION,
    { id: 'contract', typeKey: 'contract', keyDateField: 'endsOn' },
  ],
  trip: [
    { id: 'tripItself', typeKey: 'trip', keyDateField: 'startsOn' },
    PASSPORT,
    { id: 'idCard', typeKey: 'id_card', keyDateField: 'expiresOn' },
    { id: 'travelInsurance', typeKey: 'insurance_policy', keyDateField: 'renewsOn' },
    DRIVING_LICENCE,
    { id: 'beforeYouGo', typeKey: 'task', keyDateField: 'dueOn' },
  ],
};
