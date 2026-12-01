import { Injectable } from '@nestjs/common';
import { calendarDateIn, isoDayOf, lifecycleAfterDisposal } from '@omniva/domain-rules';
import {
  DisposalSchema,
  MAX_RECORD_TITLE_LENGTH,
  type Disposal,
  type DisposalMethod,
  type Disposed,
  type DisposalState,
  type DisposeRequest,
  type ObligationToAskAbout,
  type RecordView,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { LifecycleChangeRefused } from '../../records/errors/lifecycle-change-refused.js';
import { LinkNotFound } from '../../records/errors/link-not-found.js';
import { RecordLinks } from '../../records/links/record-links.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordLookup } from '../../records/record-lookup.js';
import { WorkspaceNotificationTimes } from '../../workspaces/workspace-notification-times.js';
import { CancellationLibrary } from '../subscriptions/cancellation-library.js';
import { DISPOSAL_TYPE_KEY } from './assets-pack.js';
import { ItemRecords } from './item-records.js';

const OBLIGATION_BLOCK = 'obligation';
const DOCUMENT_BLOCK = 'document';
const EVENT_BLOCK = 'event';
/** The Type whose reminders end with the Item it is about (GLOSSARY.md, Disposal). */
const WARRANTY_DOCUMENT_TYPE_KEY = 'warranty_document';

const TITLE_PREFIX: Readonly<Record<DisposalMethod, string>> = {
  sold: 'Sold',
  given_away: 'Given away',
  discarded: 'Discarded',
};

/**
 * A member disposing of an Item, safely (spec H2 97–98, GLOSSARY.md, Disposal): the Item becomes
 * disposed and its warranty ends with it, but an Obligation linked to it is only ever asked
 * about, and ends only when the member confirms it has. Omniva never assumes (CODING_STANDARDS §7).
 */
@Injectable()
export class DisposalLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
    private readonly items: ItemRecords,
    private readonly lookup: RecordLookup,
    private readonly cancellation: CancellationLibrary,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  /** Disposes of the Item, notes how, and lists the Obligations still to ask the member about. */
  async dispose(
    access: WorkspaceAccess,
    itemId: string,
    { how, disposedOn, salePrice }: DisposeRequest,
  ): Promise<Disposed> {
    const { timeZone } = await this.notificationTimes.of(access.workspaceId);
    const day = disposedOn ?? isoDayOf(calendarDateIn(this.clock.now(), timeZone));
    return this.database.$scopedTransaction(access, async (transaction) => {
      const item = await this.items.itemIn(transaction, access, itemId);
      const record = await this.changes.changeLifecycleState(
        transaction,
        access,
        itemId,
        lifecycleAfterDisposal,
      );
      const outcome = await this.changes.createIn(transaction, access, {
        typeKey: DISPOSAL_TYPE_KEY,
        title: `${TITLE_PREFIX[how]} ${item.title}`.slice(0, MAX_RECORD_TITLE_LENGTH),
        fields: {
          how,
          disposedOn: day,
          ...(salePrice !== undefined && {
            salePrice: salePrice.minorUnits,
            currency: salePrice.currency,
          }),
        },
      });
      await this.links.createIn(transaction, access, outcome.id, {
        toRecordId: itemId,
        relationship: 'related_to',
      });
      await this.endWarrantiesOf(transaction, access, itemId);
      return {
        record,
        disposal: disposalOf(outcome),
        toAskAbout: await this.toAskAbout(transaction, access, itemId),
      };
    });
  }

  /** What the member said about disposing of the Item, and what is still to ask them. */
  async stateOf(access: WorkspaceAccess, itemId: string): Promise<DisposalState> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await this.items.itemIn(transaction, access, itemId);
      const disposals = await this.links.linkedOfBlockIn(transaction, access, itemId, EVENT_BLOCK);
      const found = disposals.find(({ typeKey }) => typeKey === DISPOSAL_TYPE_KEY);
      const outcome =
        found === undefined
          ? undefined
          : (await this.lookup.inTransaction(transaction, access, found.id)).record;
      return {
        disposal: outcome === undefined ? null : disposalOf(outcome),
        toAskAbout: await this.toAskAbout(transaction, access, itemId),
      };
    });
  }

  /** Ends the Obligation, because the member confirmed it has really ended. */
  async confirmObligationEnded(
    access: WorkspaceAccess,
    itemId: string,
    obligationId: string,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const item = await this.items.itemIn(transaction, access, itemId);
      if (item.lifecycleState !== 'disposed') {
        throw new LifecycleChangeRefused('The Item has not been disposed of.');
      }
      const linked = await this.links.linkedOfBlockIn(
        transaction,
        access,
        itemId,
        OBLIGATION_BLOCK,
      );
      if (!linked.some(({ id }) => id === obligationId)) {
        throw new LinkNotFound('That Obligation is not linked to the Item.');
      }
      return this.cancellation.confirmEndedIn(transaction, access, obligationId);
    });
  }

  /** The Obligations linked to the Item that have not been confirmed ended, oldest link first. */
  private async toAskAbout(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    itemId: string,
  ): Promise<ObligationToAskAbout[]> {
    const linked = await this.links.linkedOfBlockIn(transaction, access, itemId, OBLIGATION_BLOCK);
    return linked.flatMap(({ id, title, typeKey, lifecycleState }) =>
      lifecycleState === null || lifecycleState === 'ended'
        ? []
        : [{ id, title, typeKey, lifecycleState }],
    );
  }

  /** A warranty ends with the Item: its Warranty documents stop reminding of an expiry. */
  private async endWarrantiesOf(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    itemId: string,
  ): Promise<void> {
    const documents = await this.links.linkedOfBlockIn(transaction, access, itemId, DOCUMENT_BLOCK);
    for (const { id, typeKey } of documents) {
      if (typeKey === WARRANTY_DOCUMENT_TYPE_KEY) {
        await this.changes.stopRemindersIn(transaction, access, id);
      }
    }
  }
}

/** What a disposal record holds, as the API shows it. */
function disposalOf({ fields }: RecordView): Disposal {
  const { salePrice, currency } = fields;
  // Written only after validation against the Type, but a field is untyped when read back (§4).
  return DisposalSchema.parse({
    how: fields.how,
    disposedOn: fields.disposedOn,
    salePrice:
      typeof salePrice === 'number' && typeof currency === 'string'
        ? { minorUnits: salePrice, currency }
        : null,
  });
}
