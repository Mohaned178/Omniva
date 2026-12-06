import { Module, type OnModuleInit } from '@nestjs/common';
import { IdentityWorkerModule } from '../identity/identity-worker.module.js';
import { NotificationsWorkerModule } from '../notifications/notifications-worker.module.js';
import { RecordChangeSubscribers } from '../records/change-notifications/record-change-subscribers.js';
import { RecordsWorkerModule } from '../records/records-worker.module.js';
import { WorkspacesWorkerModule } from '../workspaces/workspaces-worker.module.js';
import { AttentionList } from './attention-list.js';
import { LateReminderCheck } from './late-reminder-check.js';
import { LateReminders } from './late-reminders.js';
import { ReminderDeliveries } from './reminder-deliveries.js';
import { ReminderDueCheck } from './reminder-due-check.js';
import { ReminderEmails } from './reminder-emails.js';
import { ReminderReconciliation } from './reminder-reconciliation.js';
import { ReminderReconciliationJob } from './reminder-reconciliation-job.js';
import { ReminderSchedule } from './reminder-schedule.js';
import { WorkspaceToday } from './workspace-today.js';

/**
 * Scheduling & Reminders, worker side (ADR 0006, ADR 0012): keeps each record's due notices in
 * step with its changes, delivers them as they come due, reconciles them every day, and alerts the operators to any
 * that is late.
 */
@Module({
  imports: [
    RecordsWorkerModule,
    WorkspacesWorkerModule,
    IdentityWorkerModule,
    NotificationsWorkerModule,
  ],
  providers: [
    AttentionList,
    ReminderSchedule,
    ReminderDeliveries,
    ReminderEmails,
    ReminderDueCheck,
    ReminderReconciliation,
    ReminderReconciliationJob,
    WorkspaceToday,
    LateReminders,
    LateReminderCheck,
  ],
  exports: [AttentionList, WorkspaceToday],
})
export class RemindersWorkerModule implements OnModuleInit {
  constructor(
    private readonly recordChanges: RecordChangeSubscribers,
    private readonly schedule: ReminderSchedule,
  ) {}

  /** A change notification can arrive twice; rebuilding the record's schedule is safe to repeat. */
  onModuleInit(): void {
    this.recordChanges.subscribe(({ workspaceId, recordId }) =>
      this.schedule.rebuildFor(workspaceId, recordId),
    );
  }
}
