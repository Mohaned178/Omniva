/**
 * What each built-in Key date is, as a clause that takes a time after it: "the trial ends in 1
 * day". A date the table does not know, such as one of the user's own, is said plainly.
 */
const PHRASES: Readonly<Record<string, string>> = {
  warrantyExpiresOn: 'the warranty ends',
  serviceDueOn: 'the next service is due',
  valuationDueOn: 'the next valuation is due',
  registrationExpiresOn: 'the registration expires',
  inspectionDueOn: 'the next inspection is due',
  expiresOn: 'it expires',
  endsOn: 'it ends',
  nextPaymentOn: 'the next payment is due',
  dueOn: 'it is due',
  nextBillOn: 'the next bill is due',
  renewsOn: 'it renews',
  trialEndsOn: 'the trial ends',
  startsOn: 'it starts',
  startsAt: 'it starts',
};

const FALLBACK_PHRASE = 'it has an important date';

export function keyDatePhrase(fieldKey: string): string {
  return PHRASES[fieldKey] ?? FALLBACK_PHRASE;
}
