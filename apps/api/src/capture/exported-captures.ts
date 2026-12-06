import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** A Capture a Full export takes along. */
export interface ExportedCaptureRow {
  readonly id: string;
  readonly text: string | null;
  readonly hintRecordId: string | null;
  readonly dateHint: string | null;
  readonly capturedAt: Date;
  readonly sortedAt: Date | null;
  readonly sortedRecordId: string | null;
  readonly emailSender: string | null;
  readonly emailSubject: string | null;
}

/** Capture & Ingestion's interface for the Full export: every Capture, sorted or not. */
@Injectable()
export class ExportedCaptures {
  async allIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<readonly ExportedCaptureRow[]> {
    return transaction.capture.findMany({
      where: { workspaceId },
      orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        text: true,
        hintRecordId: true,
        dateHint: true,
        capturedAt: true,
        sortedAt: true,
        sortedRecordId: true,
        emailSender: true,
        emailSubject: true,
      },
    });
  }
}
