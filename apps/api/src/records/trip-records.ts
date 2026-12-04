import { Injectable } from '@nestjs/common';
import { RecordFieldsSchema, type LifecycleState, type RecordFields } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { TypeCatalog } from './type-catalog.js';

/** A record at the end of a Link around a Trip, with what the Trip checks read of it. */
export interface TripNeighbour {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
  readonly fields: RecordFields;
}

/** A Person the Trip involves, with the records that bear on their travelling. */
export interface TripTraveller {
  readonly person: { readonly id: string; readonly title: string };
  /** The Identity documents the Person is the Holder of. */
  readonly identityDocuments: readonly TripNeighbour[];
  /** The records that cover the Person. */
  readonly covering: readonly TripNeighbour[];
}

export interface TripNeighbourhood {
  readonly trip: TripNeighbour;
  readonly travellers: readonly TripTraveller[];
}

const PERSON_TYPE_KEY = 'person';

const NEIGHBOUR_SELECT = {
  id: true,
  title: true,
  typeKey: true,
  lifecycleState: true,
  isArchived: true,
  fields: true,
} as const;

interface StoredNeighbour {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
  readonly fields: unknown;
}

function neighbourOf(stored: StoredNeighbour): TripNeighbour {
  // Written only after validation against the Type, but JSON comes back untyped (§4).
  return { ...stored, fields: RecordFieldsSchema.parse(stored.fields) };
}

/**
 * Records core's interface for Insights & Inferred connections: a Trip, the Persons it
 * involves, and what is linked to each of them, inside the caller's scoped transaction. It
 * reads; what the Links mean for the journey is the rules' to decide.
 */
@Injectable()
export class TripRecords {
  constructor(private readonly types: TypeCatalog) {}

  /** The record and its Travellers; a record of another workspace is simply not found. */
  async around(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<TripNeighbourhood> {
    const trip = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: NEIGHBOUR_SELECT,
    });
    if (trip === null) throw new RecordNotFound('No such record.');
    const involved = await transaction.link.findMany({
      where: {
        workspaceId,
        fromRecordId: recordId,
        relationship: 'involves',
        to: { typeKey: PERSON_TYPE_KEY },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { to: { select: { id: true, title: true } } },
    });
    const holderTypeKeys = this.types
      .all()
      .filter(({ hasHolder }) => hasHolder === true)
      .map(({ key }) => key);
    const travellers = await Promise.all(
      involved.map(({ to }) => this.travellerOf(transaction, workspaceId, to, holderTypeKeys)),
    );
    return { trip: neighbourOf(trip), travellers };
  }

  private async travellerOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    person: { readonly id: string; readonly title: string },
    holderTypeKeys: readonly string[],
  ): Promise<TripTraveller> {
    const [holding, covering] = await Promise.all([
      transaction.link.findMany({
        where: {
          workspaceId,
          toRecordId: person.id,
          relationship: 'involves',
          from: { typeKey: { in: [...holderTypeKeys] } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { from: { select: NEIGHBOUR_SELECT } },
      }),
      transaction.link.findMany({
        where: { workspaceId, toRecordId: person.id, relationship: 'covers' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { from: { select: NEIGHBOUR_SELECT } },
      }),
    ]);
    return {
      person,
      identityDocuments: holding.map(({ from }) => neighbourOf(from)),
      covering: covering.map(({ from }) => neighbourOf(from)),
    };
  }
}
