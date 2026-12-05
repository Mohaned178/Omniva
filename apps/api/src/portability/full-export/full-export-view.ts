import type { FullExport, FullExportStatus } from '@omniva/schemas';
import type { StoredFullExport } from './stored-full-export.js';

/**
 * A full export as the API shows it. Its status reads the clock rather than waiting for a
 * worker to mark it: a ZIP past its time is expired the moment its time ends, and one still
 * unfinished past the limit has failed (ADR 0012: nothing depends on a sweep having run).
 */
export function fullExportViewOf(
  row: StoredFullExport,
  now: Date,
  preparingLimitMs: number,
): FullExport {
  return {
    id: row.id,
    status: statusOf(row, now, preparingLimitMs),
    requestedAt: row.requestedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    sizeBytes: row.sizeBytes,
  };
}

function statusOf(row: StoredFullExport, now: Date, preparingLimitMs: number): FullExportStatus {
  if (row.status === 'ready') {
    const isPastItsTime =
      row.removedAt !== null || (row.expiresAt?.getTime() ?? 0) <= now.getTime();
    return isPastItsTime ? 'expired' : 'ready';
  }
  const hasRunOutOfTime = row.requestedAt.getTime() + preparingLimitMs <= now.getTime();
  return hasRunOutOfTime ? 'failed' : 'preparing';
}
