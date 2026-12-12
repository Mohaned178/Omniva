'use client';

import type { RecordView, TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { RecordCoverage } from '@/components/cover/record-coverage';
import { FILES_ID, RecordFiles } from '@/components/files/record-files';
import { CONNECTED_ID, RecordLinksSection } from '@/components/links/record-links-section';
import { RecordDetails } from '@/components/records/record-details';
import { HISTORY_ID, RecordHistory } from '@/components/records/record-history';
import { IMPORTANT_DATES_ID } from '@/components/records/record-important-dates';
import { RecordJumpLinks, type JumpSection } from '@/components/records/record-jump-links';
import { COSTS_ID } from '@/components/costs/record-costs';
import { BOOKINGS_ID, isBookingOfTrip, TripBookings } from './trip-bookings';
import { TripCosts, useHasTripCosts } from './trip-costs';
import { TripDates } from './trip-dates';
import { RecordTrip, TRIP_CHECKS_ID } from './record-trip';

/**
 * A Trip's page below its header (Figma "Trip option A"): Before you go, Bookings, Dates, Costs and
 * History in the main column, Connected and Files beside it. On a phone the columns follow one
 * another in that order.
 */
export function TripBody({
  record,
  type,
  hasUnmadeLinks,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
  readonly hasUnmadeLinks: boolean;
}) {
  const sections = useTripJumpSections(record.id);
  return (
    <>
      <RecordJumpLinks sections={sections} />
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <RecordTrip recordId={record.id} />
          <TripBookings tripId={record.id} />
          <TripDates record={record} type={type} />
          <TripCosts tripId={record.id} />
          {/* The trip's own fields are shown above; this holds its notes, tags and added fields. */}
          <RecordDetails record={record} type={type} isExtrasOnly />
          <RecordHistory record={record} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <RecordLinksSection
            recordId={record.id}
            hasUnmadeLinks={hasUnmadeLinks}
            isTrip
            isShownElsewhere={isBookingOfTrip}
          />
          <RecordFiles recordId={record.id} isTrip />
          <RecordCoverage recordId={record.id} />
        </div>
      </div>
    </>
  );
}

/** The sections "Jump to" leads to, in the order of Figma's chips. */
function useTripJumpSections(tripId: string): readonly JumpSection[] {
  const t = useTranslations();
  const hasCosts = useHasTripCosts(tripId);
  const sections: readonly (JumpSection | false)[] = [
    { id: TRIP_CHECKS_ID, label: t('tripChecks.heading') },
    { id: BOOKINGS_ID, label: t('trips.bookings.heading') },
    { id: IMPORTANT_DATES_ID, label: t('trips.dates.heading') },
    hasCosts && { id: COSTS_ID, label: t('costs.card.heading') },
    { id: CONNECTED_ID, label: t('links.heading') },
    { id: FILES_ID, label: t('files.heading') },
    { id: HISTORY_ID, label: t('records.history.heading') },
  ];
  return sections.filter((section): section is JumpSection => section !== false);
}
