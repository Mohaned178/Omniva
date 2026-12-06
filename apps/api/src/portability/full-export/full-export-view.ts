import type { FullExport, FullExportStatus } from '@omniva/schemas';
import { FULL_EXPORT_PREPARING_LIMIT_MS } from './full-export-policy.js';
import type { StoredFullExport } from './stored-full-export.js';

/**
 * A full export as the API shows it. Its status reads the clock rather than waiting for a
 * worker to mark it: a ZIP past its time is expired the moment its time ends, and one still
 * unfinished past the limit has failed (ADR 0012: nothing depends on a sweep having run).
 */
export function fullExportViewOf(row: StoredFullExport, now: Date): FullExport {
  return {
    id: row.id,
    status: statusOf(row, now),
    requestedAt: row.requestedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    sizeBytes: row.sizeBytes,
  };
}

function statusOf(row: StoredFullExport, now: Date): FullExportStatus {
  if (row.status === 'ready') {
    const isPastItsTime =
      row.removedAt !== null || (row.expiresAt?.getTime() ?? 0) <= now.getTime();
    return isPastItsTime ? 'expired' : 'ready';
  }
  const hasRunOutOfTime =
    row.requestedAt.getTime() + FULL_EXPORT_PREPARING_LIMIT_MS <= now.getTime();
  return hasRunOutOfTime ? 'failed' : 'preparing';
}
