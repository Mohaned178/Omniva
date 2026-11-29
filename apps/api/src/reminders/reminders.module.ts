import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { AttentionList } from './attention-list.js';
import { AttentionListController } from './attention-list.controller.js';
import { RecordOccurrenceWindow } from './record-occurrence-window.js';
import { RecordOccurrencesController } from './record-occurrences.controller.js';
import { ReminderSchedule } from './reminder-schedule.js';
import { ReminderStatusController } from './reminder-status.controller.js';
import { ReminderStatuses } from './reminder-statuses.js';
import { WorkspaceToday } from './workspace-today.js';

/**
 * Scheduling & Reminders, API side (ADR 0006): the attention list, what the user does about
 * their reminders, and the days each record's Key dates fall on.
 */
@Module({
  imports: [RecordsModule, WorkspacesModule],
  controllers: [AttentionListController, RecordOccurrencesController, ReminderStatusController],
  providers: [
    AttentionList,
    RecordOccurrenceWindow,
    ReminderSchedule,
    ReminderStatuses,
    WorkspaceToday,
  ],
  exports: [AttentionList, WorkspaceToday],
})
export class RemindersModule {}
