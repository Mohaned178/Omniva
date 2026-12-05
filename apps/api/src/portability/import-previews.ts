import { Injectable } from '@nestjs/common';
import { MAX_PREVIEW_ROWS, type ImportPreview, type PreviewImportQuery } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { SpreadsheetChecks } from './spreadsheet-checks.js';

/**
 * A member checking a spreadsheet before importing it (spec L136): its columns and what each
 * seems to be, and each row as it would import, with what is wrong with the rows that cannot.
 * Nothing is saved, and nothing of the file is kept.
 */
@Injectable()
export class ImportPreviews {
  constructor(private readonly checks: SpreadsheetChecks) {}

  async preview(
    access: WorkspaceAccess,
    query: PreviewImportQuery,
    bytes: Uint8Array,
  ): Promise<ImportPreview> {
    const { columns, mapping, rows } = await this.checks.check(access, query, bytes);
    const readyCount = rows.filter(({ problems }) => problems.length === 0).length;
    return {
      columns: [...columns],
      mapping,
      rows: rows
        .slice(0, MAX_PREVIEW_ROWS)
        .map(({ rowNumber, title, problems }) => ({ rowNumber, title, problems: [...problems] })),
      rowCount: rows.length,
      readyCount,
      skippedCount: rows.length - readyCount,
    };
  }
}
