import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module.js';
import { RecordsModule } from '../records/records.module.js';
import { ImportBatchLog } from './import-batch-log.js';
import { ImportPreviews } from './import-previews.js';
import { ImportUndo } from './import-undo.js';
import { ImportsController } from './imports.controller.js';
import { SpreadsheetChecks } from './spreadsheet-checks.js';
import { SpreadsheetImports } from './spreadsheet-imports.js';

/** Portability: bringing records in from a spreadsheet, as one batch (ADR 0006). */
@Module({
  imports: [HistoryModule, RecordsModule],
  controllers: [ImportsController],
  providers: [ImportBatchLog, ImportPreviews, ImportUndo, SpreadsheetChecks, SpreadsheetImports],
  exports: [ImportBatchLog],
})
export class PortabilityModule {}
