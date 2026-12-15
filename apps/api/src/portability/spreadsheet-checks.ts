import { Injectable } from '@nestjs/common';
import { calendarDateOf } from '@omniva/domain-rules';
import {
  hasImportableCycle,
  type ImportColumn,
  type ImportFormat,
  type ImportMapping,
  type TypeDefinition,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { WorkspaceMainCurrency } from '../workspaces/workspace-main-currency.js';
import { WorkspaceTypes } from '../records/workspace-types.js';
import { suggestedMapping, suggestedTargets } from './column-matching.js';
import { InvalidImportMapping } from './errors/invalid-import-mapping.js';
import { UnknownImportType } from './errors/unknown-import-type.js';
import { checkedRowsOf, type CheckedRow } from './import-rows.js';
import { readSpreadsheet } from './spreadsheet/read-spreadsheet.js';

/** What a spreadsheet would import into a Type, before anything is saved. */
export interface CheckedSpreadsheet {
  readonly type: TypeDefinition;
  readonly columns: readonly ImportColumn[];
  /** The mapping the rows were checked with; null when none was sent and none could be suggested. */
  readonly mapping: ImportMapping | null;
  readonly rows: readonly CheckedRow[];
}

interface SpreadsheetToCheck {
  readonly typeKey: string;
  readonly format: ImportFormat;
  readonly mapping?: ImportMapping | undefined;
}

/**
 * Reads a spreadsheet and judges its rows against a Type. The preview shows the result and the
 * import acts on it, so both judge the same way and nothing is imported that was not shown.
 */
@Injectable()
export class SpreadsheetChecks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly types: WorkspaceTypes,
    private readonly clock: Clock,
    private readonly mainCurrency: WorkspaceMainCurrency,
  ) {}

  async check(
    access: WorkspaceAccess,
    { typeKey, format, mapping }: SpreadsheetToCheck,
    bytes: Uint8Array,
  ): Promise<CheckedSpreadsheet> {
    const type = await this.typeCalled(access, typeKey);
    const grid = await readSpreadsheet(bytes, format);
    const headings = (grid[0] ?? []).map((cell) => (cell === null ? '' : String(cell).trim()));
    const targets = suggestedTargets(type, headings);
    const columns = headings.map((heading, index) => ({
      index,
      heading,
      suggestedTarget: targets[index] ?? null,
    }));
    const chosen = mapping ?? suggestedMapping(targets);
    if (chosen === null) return { type, columns, mapping: null, rows: [] };
    assertMappingFits(type, chosen, columns.length);
    const today = calendarDateOf(this.clock.now());
    const mainCurrency = await this.mainCurrency.of(access.workspaceId);
    return {
      type,
      columns,
      mapping: chosen,
      rows: checkedRowsOf(grid, { type, mapping: chosen, today, mainCurrency }),
    };
  }

  private async typeCalled(access: WorkspaceAccess, typeKey: string): Promise<TypeDefinition> {
    const type = await this.database.$scopedTransaction(access, (transaction) =>
      this.types.find(transaction, access.workspaceId, typeKey),
    );
    if (!type) throw new UnknownImportType('No Type has this key.');
    return type;
  }
}

/** The mapping may name only columns the file has and fields the Type has. */
function assertMappingFits(
  type: TypeDefinition,
  mapping: ImportMapping,
  columnCount: number,
): void {
  const columns = [mapping.title, ...Object.values(mapping.fields)];
  if (mapping.cycle !== undefined) {
    if (!hasImportableCycle(type)) {
      throw new InvalidImportMapping('The mapping names a cycle the Type does not have.');
    }
    columns.push(mapping.cycle);
  }
  if (columns.some((column) => column >= columnCount)) {
    throw new InvalidImportMapping('The mapping names a column the file does not have.');
  }
  const fieldKeys = new Set(type.fields.map(({ key }) => key));
  if (Object.keys(mapping.fields).some((key) => !fieldKeys.has(key))) {
    throw new InvalidImportMapping('The mapping names a field the Type does not have.');
  }
}
