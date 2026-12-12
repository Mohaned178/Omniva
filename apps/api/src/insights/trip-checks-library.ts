import { Injectable } from '@nestjs/common';
import {
  calendarDateIn,
  isCoverInForce,
  isoDayOf,
  tripDocumentCheck,
  tripDocumentMarginMonths,
  tripDocumentsRequiredThrough,
  tripInsuranceCheck,
  tripStatusOf,
  type TripDates,
} from '@omniva/domain-rules';
import type { TripChecks } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { TripRecords, type TripNeighbour, type TripTraveller } from '../records/trip-records.js';
import { WorkspaceNotificationTimes } from '../workspaces/workspace-notification-times.js';
import { NotATrip } from './errors/not-a-trip.js';

const TRIP_TYPE_KEY = 'trip';
const INSURANCE_POLICY_TYPE_KEY = 'insurance_policy';
/**
 * The Identity documents that let someone in at a border. A driving licence is one too, but
 * it would let a lapsed passport pass as valid, so it is left out rather than trusted.
 */
const TRAVEL_DOCUMENT_TYPE_KEYS: ReadonlySet<string> = new Set([
  'passport',
  'id_card',
  'residence_permit',
]);

function textOf(neighbour: TripNeighbour, field: string): string | undefined {
  const value = neighbour.fields[field];
  return typeof value === 'string' ? value : undefined;
}

function numberOf(neighbour: TripNeighbour, field: string): number | undefined {
  const value = neighbour.fields[field];
  return typeof value === 'number' ? value : undefined;
}

function documentsValidUntilOf(endsOn: string | undefined, marginMonths: number): string | null {
  const day = tripDocumentsRequiredThrough(endsOn, marginMonths);
  return day === undefined ? null : isoDayOf(day);
}

/** A member seeing the checks of a Trip: Inferred connections, computed when asked, never stored. */
@Injectable()
export class TripChecksLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly tripRecords: TripRecords,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  /**
   * Where the Trip is by date, and for each Traveller whether their Identity document lasts
   * through the Trip plus the margin and whether a policy that covers them spans its dates.
   * Entry requirements are never stated here: that is left to the user to check.
   */
  async of(access: WorkspaceAccess, recordId: string): Promise<TripChecks> {
    const { trip, travellers } = await this.database.$scopedTransaction(access, (transaction) =>
      this.tripRecords.around(transaction, access.workspaceId, recordId),
    );
    if (trip.typeKey !== TRIP_TYPE_KEY) throw new NotATrip('This record is not a trip.');
    const { timeZone } = await this.notificationTimes.of(access.workspaceId);
    const dates = { startsOn: textOf(trip, 'startsOn'), endsOn: textOf(trip, 'endsOn') };
    const marginMonths = tripDocumentMarginMonths(numberOf(trip, 'validityMarginMonths'));
    return {
      status: tripStatusOf(calendarDateIn(this.clock.now(), timeZone), dates),
      destination: textOf(trip, 'destination') ?? null,
      marginMonths,
      documentsValidUntil: documentsValidUntilOf(dates.endsOn, marginMonths),
      travellers: travellers.map((traveller) => this.checksOf(traveller, dates, marginMonths)),
    };
  }

  private checksOf(
    { person, identityDocuments, covering }: TripTraveller,
    dates: TripDates,
    marginMonths: number,
  ): TripChecks['travellers'][number] {
    const document = tripDocumentCheck({
      tripEndsOn: dates.endsOn,
      marginMonths,
      documents: identityDocuments
        .filter(({ typeKey, isArchived }) => TRAVEL_DOCUMENT_TYPE_KEYS.has(typeKey) && !isArchived)
        .map((held) => ({ id: held.id, title: held.title, expiresOn: textOf(held, 'expiresOn') })),
    });
    const insurance = tripInsuranceCheck({
      trip: dates,
      policies: covering
        .filter((record) => record.typeKey === INSURANCE_POLICY_TYPE_KEY && isCoverInForce(record))
        .map((policy) => ({
          id: policy.id,
          title: policy.title,
          startedOn: textOf(policy, 'startedOn'),
          renewsOn: textOf(policy, 'renewsOn'),
        })),
    });
    return {
      person,
      identityDocument: {
        outcome: document.outcome,
        requiredThrough:
          document.requiredThrough === undefined ? null : isoDayOf(document.requiredThrough),
        document: document.document ?? null,
      },
      insurance: {
        outcome: insurance.outcome,
        policy: insurance.outcome === 'covered' ? insurance.policy : null,
      },
    };
  }
}
