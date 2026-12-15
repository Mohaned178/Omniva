import { Module, type OnModuleInit } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { HistoryModule } from '../history/history.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { OverviewModule } from '../overview/overview.module.js';
import { RecordDeletionSteps } from '../records/record-deletion-steps.js';
import { RecordsModule } from '../records/records.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { CalendarFeedController } from './calendar-feed/calendar-feed.controller.js';
import { CalendarFeedSettingsController } from './calendar-feed/calendar-feed-settings.controller.js';
import { CalendarFeedSettingsStore } from './calendar-feed/calendar-feed-settings.js';
import { FullExportDeclaration } from './full-export/full-export-declaration.js';
import { FullExportLinks } from './full-export/full-export-links.js';
import { FullExports } from './full-export/full-exports.js';
import { FullExportsController } from './full-export/full-exports.controller.js';
import { PublishedCalendarFeed } from './calendar-feed/published-calendar-feed.js';
import { ImportBatchLog } from './import-batch-log.js';
import { ImportPreviews } from './import-previews.js';
import { ImportUndo } from './import-undo.js';
import { ImportsController } from './imports.controller.js';
import { SpreadsheetChecks } from './spreadsheet-checks.js';
import { SpreadsheetImports } from './spreadsheet-imports.js';

/**
 * Portability, API side (ADR 0006): what leaves Omniva at the user's own choosing (the
 * calendar feed, the full export) and what comes in from a spreadsheet, as one batch.
 */
@Module({
  imports: [
    FilesModule,
    HistoryModule,
    IdentityModule,
    OverviewModule,
    RecordsModule,
    WorkspacesModule,
  ],
  controllers: [
    CalendarFeedController,
    CalendarFeedSettingsController,
    FullExportsController,
    ImportsController,
  ],
  providers: [
    CalendarFeedSettingsStore,
    FullExportDeclaration,
    FullExportLinks,
    FullExports,
    ImportBatchLog,
    ImportPreviews,
    ImportUndo,
    PublishedCalendarFeed,
    SpreadsheetChecks,
    SpreadsheetImports,
  ],
  exports: [ImportBatchLog],
})
export class PortabilityModule implements OnModuleInit {
  constructor(
    private readonly deletionSteps: RecordDeletionSteps,
    private readonly fullExports: FullExports,
  ) {}

  /** No full export made before a record's Deletion can still be downloaded (ADR 0004). */
  onModuleInit(): void {
    this.deletionSteps.register((transaction, { workspaceId }) =>
      this.fullExports.endDownloadableIn(transaction, workspaceId),
    );
  }
}
