import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module.js';
import { AutomaticRecordChanges } from './automatic-record-changes.js';
import { RecordChangeAnnouncer } from './change-notifications/record-change-announcer.js';
import { CaptureRecords } from './capture-records.js';
import { CoverPhotoFiles } from './cover-photo-files.js';
import { CoverRecords } from './cover-records.js';
import { DocumentRecords } from './document-records.js';
import { MoneyRecords } from './money-records.js';
import { PersonRecords } from './person-records.js';
import { RecordChangeLog } from './record-change-log.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import { KeyDateReader } from './key-dates/key-date-reader.js';
import { ConnectionSuggestionRules } from './links/connection-suggestion-rules.js';
import { ConnectionSuggestions } from './links/connection-suggestions.js';
import { LinksController } from './links/links.controller.js';
import { RecordLinks } from './links/record-links.js';
import { RecordChanges } from './record-changes.js';
import { RecordDeletion } from './record-deletion.js';
import { RecordDeletionSteps } from './record-deletion-steps.js';
import { RecordFileAttachments } from './record-file-attachments.js';
import { RecordLibrary } from './record-library.js';
import { UndoableAutomaticChanges } from './undoable-automatic-changes.js';
import { RecordLookup } from './record-lookup.js';
import { RecordSearch } from './record-search.js';
import { RecordSummaries } from './record-summaries.js';
import { RecordViews } from './record-views.js';
import { SensitiveFields } from './sensitive-fields.js';
import { RecordsController } from './records.controller.js';
import { TripRecords } from './trip-records.js';
import { TypeCatalog } from './type-catalog.js';
import { UntouchedRecordRemoval } from './untouched-record-removal.js';
import { TypesController } from './types.controller.js';
import { WorkspaceTypes } from './workspace-types.js';

/** Records core: every record and its anatomy (ADR 0006, ADR 0011). */
@Module({
  imports: [HistoryModule],
  controllers: [RecordsController, LinksController, TypesController],
  providers: [
    AutomaticRecordChanges,
    CaptureRecords,
    ConnectionSuggestionRules,
    ConnectionSuggestions,
    CoverPhotoFiles,
    CoverRecords,
    DocumentRecords,
    KeyDateCollection,
    KeyDateReader,
    MoneyRecords,
    PersonRecords,
    RecordChangeAnnouncer,
    RecordChangeLog,
    RecordChanges,
    RecordDeletion,
    RecordDeletionSteps,
    RecordFileAttachments,
    RecordLibrary,
    UndoableAutomaticChanges,
    RecordLinks,
    RecordLookup,
    RecordSearch,
    RecordSummaries,
    RecordViews,
    SensitiveFields,
    TripRecords,
    TypeCatalog,
    UntouchedRecordRemoval,
    WorkspaceTypes,
  ],
  exports: [
    AutomaticRecordChanges,
    CaptureRecords,
    ConnectionSuggestionRules,
    CoverPhotoFiles,
    CoverRecords,
    DocumentRecords,
    KeyDateReader,
    MoneyRecords,
    PersonRecords,
    RecordChanges,
    RecordDeletionSteps,
    RecordFileAttachments,
    RecordLibrary,
    RecordLinks,
    RecordLookup,
    RecordSearch,
    RecordSummaries,
    TripRecords,
    TypeCatalog,
    UntouchedRecordRemoval,
    WorkspaceTypes,
  ],
})
export class RecordsModule {}
