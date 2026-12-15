import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module.js';
import { AutomaticRecordChanges } from './automatic-record-changes.js';
import { RecordChangeAnnouncer } from './change-notifications/record-change-announcer.js';
import { RecordChangeDispatcher } from './change-notifications/record-change-dispatcher.js';
import { RecordChangeSubscribers } from './change-notifications/record-change-subscribers.js';
import { FindTaskMarkers } from './find-task-markers.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import { ConnectionSuggestionRules } from './links/connection-suggestion-rules.js';
import { UnconnectedRecords } from './links/unconnected-records.js';
import { KeyDateReader } from './key-dates/key-date-reader.js';
import { PassedKeyDates } from './key-dates/passed-key-dates.js';
import { RecordExport } from './record-export.js';
import { RecordChangeLog } from './record-change-log.js';
import { RecordViews } from './record-views.js';
import { SensitiveFields } from './sensitive-fields.js';
import { RecordNames } from './record-names.js';

/**
 * Records core, worker side: passes each durable change notification on to the modules that
 * subscribe to record changes (ADR 0008), lets them read the Key-date collection, and makes the
 * changes Omniva makes to records on its own once their dates pass.
 */
@Module({
  imports: [HistoryModule],
  providers: [
    AutomaticRecordChanges,
    ConnectionSuggestionRules,
    FindTaskMarkers,
    KeyDateCollection,
    KeyDateReader,
    PassedKeyDates,
    RecordChangeAnnouncer,
    RecordChangeDispatcher,
    RecordChangeLog,
    RecordChangeSubscribers,
    RecordExport,
    RecordNames,
    RecordViews,
    SensitiveFields,
    UnconnectedRecords,
  ],
  exports: [
    AutomaticRecordChanges,
    ConnectionSuggestionRules,
    FindTaskMarkers,
    KeyDateReader,
    PassedKeyDates,
    RecordChangeSubscribers,
    RecordExport,
    RecordNames,
    UnconnectedRecords,
  ],
})
export class RecordsWorkerModule {}
