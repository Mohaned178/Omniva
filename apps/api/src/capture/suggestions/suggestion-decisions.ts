import { Injectable } from '@nestjs/common';
import type { Capture, CaptureSuggestion } from '@omniva/schemas';
import { CaptureFiles } from '../../files/capture-files.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { CaptureRecords } from '../../records/capture-records.js';
import { Captures } from '../captures.js';
import { CaptureNotFound } from '../errors/capture-not-found.js';
import { CaptureSuggestionNotFound } from './errors/capture-suggestion-not-found.js';

type SuggestionKind = CaptureSuggestion['kind'];

/** What a Trip started from a booking is called until the user names it. */
const NEW_TRIP_TITLE = 'New trip';

interface StoredSuggestion {
  readonly id: string;
  readonly captureId: string;
  readonly kind: string;
  readonly recordId: string | null;
  readonly otherCaptureId: string | null;
}

/** What confirming a suggestion does; it answers with the id of the Capture the user is left with. */
type Confirmation = (
  transaction: DatabaseTransaction,
  access: WorkspaceAccess,
  suggestion: StoredSuggestion,
) => Promise<string>;

/**
 * The user's answer to a suggestion about a Capture (spec F75, F76). Omniva suggests; only
 * confirming acts, and a merge is never done silently. What confirming does is one entry per
 * kind, so a new kind of suggestion cannot be left without one.
 */
@Injectable()
export class SuggestionDecisions {
  private readonly confirmations: Readonly<Record<SuggestionKind, Confirmation>> = {
    matches_record: (transaction, access, suggestion) =>
      this.setLikelyRecord(transaction, access, suggestion),
    possible_duplicate: (transaction, access, suggestion) =>
      this.mergeIntoOther(transaction, access, suggestion),
    create_trip: (transaction, access, suggestion) =>
      this.startTrip(transaction, access, suggestion),
  };

  constructor(
    private readonly database: ScopedDatabase,
    private readonly captures: Captures,
    private readonly records: CaptureRecords,
    private readonly files: CaptureFiles,
  ) {}

  /** Does what the suggestion says: names the likely record, or merges the duplicate away. */
  async confirm(
    access: WorkspaceAccess,
    captureId: string,
    suggestionId: string,
  ): Promise<Capture> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const suggestion = await this.find(transaction, access, captureId, suggestionId);
      const confirmation = this.confirmations[suggestion.kind];
      const keptCaptureId = await confirmation(transaction, access, suggestion);
      return this.captures.shownIn(transaction, access, keptCaptureId);
    });
  }

  /** Sets the suggestion aside; nothing else changes. */
  async dismiss(
    access: WorkspaceAccess,
    captureId: string,
    suggestionId: string,
  ): Promise<Capture> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await this.find(transaction, access, captureId, suggestionId);
      await transaction.captureSuggestion.delete({ where: { id: suggestionId } });
      return this.captures.shownIn(transaction, access, captureId);
    });
  }

  private async find(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
    suggestionId: string,
  ): Promise<StoredSuggestion & { readonly kind: SuggestionKind }> {
    const suggestion = await transaction.captureSuggestion.findFirst({
      where: { id: suggestionId, captureId, workspaceId: access.workspaceId },
      select: { id: true, captureId: true, kind: true, recordId: true, otherCaptureId: true },
    });
    const kind = (Object.keys(this.confirmations) as SuggestionKind[]).find(
      (known) => known === suggestion?.kind,
    );
    if (!suggestion || kind === undefined) {
      throw new CaptureSuggestionNotFound('No such suggestion.');
    }
    return { ...suggestion, kind };
  }

  /** The record becomes the one the Capture likely belongs with, as if the user had said so. */
  private async setLikelyRecord(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    suggestion: StoredSuggestion,
  ): Promise<string> {
    if (suggestion.recordId === null) throw new CaptureSuggestionNotFound('No such suggestion.');
    const record = await this.records.require(transaction, access, suggestion.recordId);
    await transaction.capture.update({
      where: { id: suggestion.captureId },
      data: { hintRecordId: record.id },
    });
    await transaction.captureSuggestion.deleteMany({
      where: { captureId: suggestion.captureId, kind: 'matches_record' },
    });
    return suggestion.captureId;
  }

  /**
   * Makes the Trip the user agreed to and names it as the record the Capture likely belongs
   * with, so sorting the booking into a record makes it part of the trip. Only the Trip is
   * made: the Capture stays in the Inbox until the user sorts it (ADR 0005).
   */
  private async startTrip(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    suggestion: StoredSuggestion,
  ): Promise<string> {
    const trip = await this.records.create(transaction, access, {
      typeKey: 'trip',
      title: NEW_TRIP_TITLE,
      fields: {},
    });
    await transaction.capture.update({
      where: { id: suggestion.captureId },
      data: { hintRecordId: trip.id },
    });
    await transaction.captureSuggestion.deleteMany({
      where: { captureId: suggestion.captureId, kind: 'create_trip' },
    });
    return suggestion.captureId;
  }

  /**
   * Folds the Capture into the one it duplicates: its files move over, and its hints too where
   * the other has none. Then only the one remains.
   */
  private async mergeIntoOther(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    suggestion: StoredSuggestion,
  ): Promise<string> {
    if (suggestion.otherCaptureId === null) {
      throw new CaptureSuggestionNotFound('No such suggestion.');
    }
    const select = { id: true, hintRecordId: true, dateHint: true } as const;
    const merged = await transaction.capture.findFirst({
      where: { id: suggestion.captureId, workspaceId: access.workspaceId },
      select,
    });
    const kept = await transaction.capture.findFirst({
      where: { id: suggestion.otherCaptureId, workspaceId: access.workspaceId, sortedAt: null },
      select,
    });
    if (!merged || !kept) throw new CaptureNotFound('No such capture.');
    await this.files.moveHeld(transaction, access, merged.id, kept.id);
    await transaction.capture.update({
      where: { id: kept.id },
      data: {
        hintRecordId: kept.hintRecordId ?? merged.hintRecordId,
        dateHint: kept.dateHint ?? merged.dateHint,
      },
    });
    await transaction.capture.delete({ where: { id: merged.id } });
    return kept.id;
  }
}
