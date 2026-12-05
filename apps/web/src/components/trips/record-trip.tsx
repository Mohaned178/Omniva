'use client';

import type { TripChecks } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useDayText } from '@/components/costs/use-day-text';
import { recordPath } from '@/lib/routes';
import { useTripChecks } from './trip-queries';

type Traveller = TripChecks['travellers'][number];

/**
 * Where a trip is by date, and for each traveller whether their identity document and a
 * policy cover it. It never states entry requirements: it asks the user to check them.
 */
export function RecordTrip({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('tripChecks');
  const headingId = useId();
  const checks = useTripChecks(recordId).data;
  if (checks === undefined) return null;

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <p>{t(`status.${checks.status}`)}</p>
      {checks.travellers.length === 0 ? (
        <p className="text-muted-foreground">{t('noTravellers')}</p>
      ) : (
        <ul aria-label={t('travellersLabel')} className="space-y-4">
          {checks.travellers.map((traveller) => (
            <TravellerChecks key={traveller.person.id} traveller={traveller} checks={checks} />
          ))}
        </ul>
      )}
      <p className="text-muted-foreground">
        {checks.destination === null
          ? t('entryRequirements.anywhere')
          : t('entryRequirements.destination', { destination: checks.destination })}
      </p>
    </section>
  );
}

function TravellerChecks({
  traveller,
  checks,
}: {
  readonly traveller: Traveller;
  readonly checks: TripChecks;
}) {
  return (
    <li className="space-y-1 rounded-md border p-4">
      <p className="font-medium">
        <Link href={recordPath(traveller.person.id)} className="underline">
          {traveller.person.title}
        </Link>
      </p>
      <IdentityDocumentLine check={traveller.identityDocument} marginMonths={checks.marginMonths} />
      <InsuranceLine check={traveller.insurance} />
    </li>
  );
}

function IdentityDocumentLine({
  check,
  marginMonths,
}: {
  readonly check: Traveller['identityDocument'];
  readonly marginMonths: number;
}) {
  const t = useTranslations('tripChecks.identityDocument');
  const dayText = useDayText();
  const values = {
    document: check.document?.title ?? '',
    date: check.requiredThrough === null ? '' : dayText(check.requiredThrough),
    months: marginMonths,
  };
  if (check.outcome === 'cannot_tell' && check.requiredThrough === null) {
    return <p>{t('noEndDate')}</p>;
  }
  return <p>{t(check.outcome, values)}</p>;
}

function InsuranceLine({ check }: { readonly check: Traveller['insurance'] }) {
  const t = useTranslations('tripChecks.insurance');
  return <p>{t(check.outcome, { policy: check.policy?.title ?? '' })}</p>;
}
