'use client';

import type { TripChecks } from '@omniva/schemas';
import { Check, CircleAlert, Clock, Globe, Plane, type RisoIcon } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useDayWording } from '@/components/ui/use-day-wording';
import { SectionCard } from '@/components/ui/section-card';
import { StatusPill, type PillTone } from '@/components/ui/status-pill';
import { editRecordPath, recordPath } from '@/lib/routes';
import { useTripChecks } from './trip-queries';

type Traveller = TripChecks['travellers'][number];

/** The id the Jump to chips lead to. */
export const TRIP_CHECKS_ID = 'trip-checks';

/**
 * Where a trip is by date, and for each traveller whether their identity document and a
 * policy cover it (Figma "Card: Before you go"). It never states entry requirements: it asks the
 * user to check them.
 */
export function RecordTrip({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('tripChecks');
  const checks = useTripChecks(recordId).data;
  if (checks === undefined) return null;

  return (
    <SectionCard
      id={TRIP_CHECKS_ID}
      title={t('heading')}
      icon={Plane}
      className="scroll-mt-6 gap-3.5"
    >
      <p>{t(`status.${checks.status}`)}</p>
      {checks.travellers.length === 0 ? (
        <p className="text-muted-foreground">{t('noTravellers')}</p>
      ) : (
        <>
          <p aria-hidden="true" className="text-eyebrow text-faint-foreground uppercase">
            {t('travellersEyebrow')}
          </p>
          <ul aria-label={t('travellersLabel')} className="grid gap-3.5">
            {checks.travellers.map((traveller) => (
              <TravellerChecks key={traveller.person.id} traveller={traveller} checks={checks} />
            ))}
          </ul>
        </>
      )}
      <EntryRequirements destination={checks.destination} />
      <p className="text-secondary text-muted-foreground flex flex-wrap items-center gap-x-2.5">
        {t('margin.text', { months: checks.marginMonths })}
        <Link
          href={editRecordPath(recordId)}
          className="text-primary-text text-label inline-flex min-h-11 items-center underline underline-offset-2 print:hidden"
        >
          {t('margin.change')}
        </Link>
      </p>
    </SectionCard>
  );
}

/** Never states what a country asks of travellers; asks the user to look it up. */
function EntryRequirements({ destination }: { readonly destination: string | null }) {
  const t = useTranslations('tripChecks.entryRequirements');
  return (
    <p className="bg-card border-border text-secondary flex items-start gap-3 rounded-xl border-2 border-dashed px-3.5 py-3">
      <Globe
        aria-hidden="true"
        focusable="false"
        size={22}
        strokeWidth={1.8}
        className="shrink-0"
      />
      {destination === null ? t('anywhere') : t('destination', { destination })}
    </p>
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
    <li className="bg-paper-raised border-border grid gap-2.5 rounded-2xl border-2 p-4">
      <p>
        <Link
          href={recordPath(traveller.person.id)}
          className="text-primary-text text-label underline underline-offset-2"
        >
          {traveller.person.title}
        </Link>
      </p>
      <IdentityDocumentLine check={traveller.identityDocument} marginMonths={checks.marginMonths} />
      <InsuranceLine check={traveller.insurance} />
    </li>
  );
}

/** One check: a pill saying how it came out, then what it rests on in words. */
function CheckLine({
  tone,
  icon,
  label,
  children,
}: {
  readonly tone: PillTone;
  readonly icon: RisoIcon;
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <StatusPill tone={tone} icon={icon}>
        {label}
      </StatusPill>
      <p className="text-secondary text-muted-foreground min-w-0 flex-1 pt-[3px]">{children}</p>
    </div>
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
  const pill = useTranslations('tripChecks.pill.identityDocument');
  const { dated: dayText } = useDayWording();
  const values = {
    document: check.document?.title ?? '',
    date: check.requiredThrough === null ? '' : dayText(check.requiredThrough),
    months: marginMonths,
  };
  const text =
    check.outcome === 'cannot_tell' && check.requiredThrough === null
      ? t('noEndDate')
      : t(check.outcome, values);
  const look = {
    valid: { tone: 'success', icon: Check },
    expires_too_soon: { tone: 'destructive', icon: CircleAlert },
    cannot_tell: { tone: 'warning', icon: Clock },
    no_document: { tone: 'warning', icon: Clock },
  } as const;
  return (
    <CheckLine {...look[check.outcome]} label={pill(check.outcome)}>
      {text}
    </CheckLine>
  );
}

function InsuranceLine({ check }: { readonly check: Traveller['insurance'] }) {
  const t = useTranslations('tripChecks.insurance');
  const pill = useTranslations('tripChecks.pill.insurance');
  const look = {
    covered: { tone: 'success', icon: Check },
    cannot_tell: { tone: 'warning', icon: Clock },
    none_found: { tone: 'warning', icon: Clock },
  } as const;
  return (
    <CheckLine {...look[check.outcome]} label={pill(check.outcome)}>
      {t(check.outcome, { policy: check.policy?.title ?? '' })}
    </CheckLine>
  );
}
