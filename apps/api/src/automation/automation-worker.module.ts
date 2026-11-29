import { Module } from '@nestjs/common';
import { RecordsWorkerModule } from '../records/records-worker.module.js';
import { WorkspacesWorkerModule } from '../workspaces/workspaces-worker.module.js';
import { AutomaticChangeLog } from './automatic-change-log.js';
import { PassedDateCheck } from './passed-date-check.js';
import { PassedDates } from './passed-dates.js';

/**
 * Automation, worker side (ADR 0006): Omniva's built-in behaviours once a Key date passes,
 * rolling auto-renewing renewals forward and expiring action-required ones (GLOSSARY.md,
 * Automatic change).
 */
@Module({
  imports: [RecordsWorkerModule, WorkspacesWorkerModule],
  providers: [AutomaticChangeLog, PassedDateCheck, PassedDates],
})
export class AutomationWorkerModule {}
