import { Injectable } from '@nestjs/common';
import { CaptureSuggestionSchema, type CaptureSuggestion } from '@omniva/schemas';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { CaptureRecords } from '../../records/capture-records.js';

/** Every kind the API describes, so a new one cannot be left out of the Inbox unseen. */
const SUGGESTION_KINDS = CaptureSuggestionSchema.shape.kind.options;

/** Reading the suggestions the Inbox shows beside each Capture. */
@Injectable()
export class ShownSuggestions {
  constructor(private readonly records: CaptureRecords) {}

  /** The suggestions of each Capture, oldest first; a Capture with none is left out. */
  async of(
    transaction: DatabaseTransaction,
    workspaceId: string,
    captureIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly CaptureSuggestion[]>> {
    const stored = await transaction.captureSuggestion.findMany({
      where: { workspaceId, captureId: { in: [...captureIds] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        captureId: true,
        kind: true,
        reason: true,
        recordId: true,
        otherCaptureId: true,
      },
    });
    const records = await this.records.named(
      transaction,
      workspaceId,
      stored.flatMap(({ recordId }) => recordId ?? []),
    );
    const byCapture = new Map<string, CaptureSuggestion[]>();
    for (const row of stored) {
      const kind = SUGGESTION_KINDS.find((known) => known === row.kind);
      if (kind === undefined) continue;
      const suggestion: CaptureSuggestion = {
        id: row.id,
        kind,
        reason: row.reason,
        record: row.recordId === null ? null : (records.get(row.recordId) ?? null),
        otherCaptureId: row.otherCaptureId,
      };
      byCapture.set(row.captureId, [...(byCapture.get(row.captureId) ?? []), suggestion]);
    }
    return byCapture;
  }
}
