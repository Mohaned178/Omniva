/**
 * How many days ahead of a Key date Omniva's default reminder comes (spec D47). The values
 * are set here, once, for every pack; a user changes them record by record.
 */

/** A free trial is about to turn into a charge: a few days is enough to decide. */
export const FREE_TRIAL_REMINDER_DAYS = 3;

/** A bill or payment that comes round often: a few days ahead is enough to have the money ready. */
export const PAYMENT_REMINDER_DAYS = 3;

/** A trip is worth a week's notice. */
export const TRIP_REMINDER_DAYS = 7;

/** A task due or a booking starting is worth a nudge the day before. */
export const DAY_BEFORE_REMINDER_DAYS = 1;

/** An annual renewal, a contract end or a warranty expiry: about a month to compare or cancel. */
export const ANNUAL_RENEWAL_REMINDER_DAYS = 30;

/** An identity document takes months to renew: about six months ahead of its expiry. */
export const IDENTITY_DOCUMENT_REMINDER_DAYS = 180;
