import { Injectable } from '@nestjs/common';
import type { CaptureChannel } from '@omniva/domain-rules';
import type { Capture, CreateCaptureRequest, Inbox } from '@omniva/schemas';
import { CaptureFiles } from '../files/capture-files.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { CaptureRecords } from '../records/capture-records.js';
import { CaptureNotFound } from './errors/capture-not-found.js';
import { ShownSuggestions } from './suggestions/shown-suggestions.js';
import { SuggestionRequests } from './suggestions/suggestion-requests.js';
import { STORED_CAPTURE_SELECT, toCapture, type StoredCapture } from './stored-capture.js';

/**
 * A member capturing things and seeing the Inbox. A Capture is raw input, not a record
 * (ADR 0005): it makes no record, Key date, reminder or link, whatever its hints say.
 */
@Injectable()
export class Captures {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly records: CaptureRecords,
    private readonly files: CaptureFiles,
    private readonly suggestions: ShownSuggestions,
    private readonly suggestionRequests: SuggestionRequests,
    private readonly clock: Clock,
    private readonly productEvents: ProductEvents,
  ) {}

  /** Saves the text and files in the Inbox, with the hints the user gave, in one transaction. */
  async capture(access: WorkspaceAccess, request: CreateCaptureRequest): Promise<Capture> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      if (request.hintRecordId !== undefined) {
        await this.records.require(transaction, access, request.hintRecordId);
      }
      const capture = await transaction.capture.create({
        data: {
          workspaceId: access.workspaceId,
          capturedBy: access.userId,
          text: request.text ?? null,
          hintRecordId: request.hintRecordId ?? null,
          dateHint: request.dateHint ?? null,
          capturedAt: this.clock.now(),
        },
        select: STORED_CAPTURE_SELECT,
      });
      await this.files.hold(transaction, access, capture.id, request.fileIds ?? []);
      await this.suggestionRequests.ask(transaction, access.workspaceId, capture.id);
      await this.productEvents.note(transaction, {
        name: 'capture-added',
        userId: access.userId,
        subjectId: capture.id,
        detail: 'app' satisfies CaptureChannel,
      });
      return this.shownOne(transaction, access, capture);
    });
  }

  /** The Captures waiting to be sorted, newest first. */
  async inbox(access: WorkspaceAccess): Promise<Inbox> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const captures = await transaction.capture.findMany({
        where: { workspaceId: access.workspaceId, sortedAt: null },
        orderBy: [{ capturedAt: 'desc' }, { id: 'asc' }],
        select: STORED_CAPTURE_SELECT,
      });
      return { captures: [...(await this.shown(transaction, access, captures))] };
    });
  }

  /** One Capture still waiting in the Inbox. */
  async get(access: WorkspaceAccess, captureId: string): Promise<Capture> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const capture = await transaction.capture.findFirst({
        where: { id: captureId, workspaceId: access.workspaceId, sortedAt: null },
        select: STORED_CAPTURE_SELECT,
      });
      if (!capture) throw new CaptureNotFound('No such capture.');
      return this.shownOne(transaction, access, capture);
    });
  }

  /** Used by the decisions on a Capture's suggestions, which answer with the Capture as it now is. */
  async shownIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
  ): Promise<Capture> {
    const capture = await transaction.capture.findFirst({
      where: { id: captureId, workspaceId: access.workspaceId, sortedAt: null },
      select: STORED_CAPTURE_SELECT,
    });
    if (!capture) throw new CaptureNotFound('No such capture.');
    return this.shownOne(transaction, access, capture);
  }

  private async shownOne(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    capture: StoredCapture,
  ): Promise<Capture> {
    const [shown] = await this.shown(transaction, access, [capture]);
    if (!shown) throw new CaptureNotFound('No such capture.');
    return shown;
  }

  private async shown(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captures: readonly StoredCapture[],
  ): Promise<readonly Capture[]> {
    const hintIds = captures.flatMap(({ hintRecordId }) => hintRecordId ?? []);
    const [hinted, files, suggested] = await Promise.all([
      this.records.named(transaction, access.workspaceId, hintIds),
      this.files.heldBy(
        transaction,
        access.workspaceId,
        captures.map(({ id }) => id),
      ),
      this.suggestions.of(
        transaction,
        access.workspaceId,
        captures.map(({ id }) => id),
      ),
    ]);
    return captures.map((capture) =>
      toCapture(
        capture,
        files.get(capture.id) ?? [],
        capture.hintRecordId === null ? undefined : hinted.get(capture.hintRecordId),
        suggested.get(capture.id) ?? [],
      ),
    );
  }
}
