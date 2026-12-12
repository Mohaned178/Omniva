'use client';

import {
  bookingStartOf,
  compareBookingStarts,
  timeZonePlaceOf,
  type BookingStart,
} from '@omniva/domain-rules';
import type { LinkView, RecordView } from '@omniva/schemas';
import { useQueries } from '@tanstack/react-query';
import { Ticket } from '@/components/icons';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useRecordLinks } from '@/components/links/link-queries';
import { recordQuery } from '@/components/records/record-queries';
import { QueryStatus } from '@/components/ui/query-status';
import { RecordRow } from '@/components/ui/record-row';
import { SectionCard } from '@/components/ui/section-card';
import { useDayWording } from '@/components/ui/use-day-wording';
import { newPartOfRecordPath, recordPath } from '@/lib/routes';

/** The id the Jump to chips lead to. */
export const BOOKINGS_ID = 'trip-bookings';

/** The Type of a Booking, which a Trip is made up of. */
export const BOOKING_TYPE_KEY = 'booking';

const TEXT_ACTION =
  'text-primary-text text-label underline underline-offset-2 inline-flex min-h-11 items-center';

/** Whether a link says the other record is a Booking that is part of this record. */
export function isBookingOfTrip(link: LinkView): boolean {
  return (
    link.relationship === 'part_of' &&
    link.direction === 'incoming' &&
    link.record.typeKey === BOOKING_TYPE_KEY
  );
}

/** The Bookings that are part of a Trip, the earliest first; those with no start last. */
function useTripBookings(tripId: string) {
  const workspaceId = useWorkspaceId();
  const links = useRecordLinks(tripId);
  const bookingIds = (links.data ?? []).filter(isBookingOfTrip).map(({ record }) => record.id);
  const records = useQueries({
    queries: bookingIds.map((id) => recordQuery(workspaceId, id)),
  });
  const isLoading = links.data === undefined || records.some(({ data }) => data === undefined);
  const bookings = records
    .map(({ data }) => data)
    .filter((record): record is RecordView => record !== undefined && record !== null)
    .map((record) => ({ record, start: bookingStartOf(textOf(record, 'startsAt')) }))
    .sort((a, b) => compareBookingStarts(a.start, b.start));
  return { bookings, isLoading, isError: links.isError || records.some(({ isError }) => isError) };
}

function textOf(record: RecordView, field: string): string | undefined {
  const value = record.fields[field];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * The Bookings of a Trip (Figma "Card: Bookings"): each an Event with its own time, shown in the
 * zone it was booked in, and a way to add another that is part of the Trip.
 */
export function TripBookings({ tripId }: { readonly tripId: string }) {
  const t = useTranslations('trips.bookings');
  const { bookings, isLoading, isError } = useTripBookings(tripId);

  return (
    <SectionCard
      id={BOOKINGS_ID}
      title={t('heading')}
      icon={Ticket}
      description={t('description')}
      className="scroll-mt-6 gap-2.5"
    >
      {isError ? (
        <p role="alert">{t('loadFailed')}</p>
      ) : isLoading ? (
        <QueryStatus isError={false} />
      ) : bookings.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul aria-label={t('list')} className="grid grid-cols-1 gap-2.5">
          {bookings.map(({ record, start }) => (
            <li key={record.id}>
              <BookingRow record={record} start={start} />
            </li>
          ))}
        </ul>
      )}
      <Link
        href={newPartOfRecordPath(BOOKING_TYPE_KEY, tripId)}
        className={`${TEXT_ACTION} self-start print:hidden`}
      >
        {t('add')}
      </Link>
    </SectionCard>
  );
}

function BookingRow({
  record,
  start,
}: {
  readonly record: RecordView;
  readonly start: BookingStart;
}) {
  const t = useTranslations('trips.bookings');
  const when = useBookingWhen();
  const provider = textOf(record, 'provider');
  const confirmation = textOf(record, 'confirmationNumber');
  const secondLine = [
    provider,
    confirmation === undefined ? undefined : t('confirmation', { number: confirmation }),
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
  const whenText = when(start);

  return (
    <RecordRow
      href={recordPath(record.id)}
      module={record.homeModule}
      letter={record.title}
      title={record.title}
      isWrapping
      {...(secondLine !== '' && { secondLine })}
      {...(whenText !== undefined && { when: whenText })}
    />
  );
}

/** "Fri 14 Mar, 07:40 London time" for a timed Booking, "Fri 14 Mar" for a day; nothing if it has no start. */
function useBookingWhen(): (start: BookingStart) => string | undefined {
  const t = useTranslations('trips.bookings.when');
  const days = useDayWording();
  return (start) => {
    switch (start.kind) {
      case 'timed': {
        const instant = start.instant.toISOString();
        return t('timed', {
          date: days.shortDateLine(start.instant, start.timeZone),
          time: days.time(instant, start.timeZone),
          place: timeZonePlaceOf(start.timeZone),
        });
      }
      case 'day':
        return t('day', { date: days.withWeekday(start.day) });
      case 'unknown':
        return undefined;
      default: {
        const unknownKind: never = start;
        return String(unknownKind);
      }
    }
  };
}
