import { Module } from '@nestjs/common';
import { AutomationModule } from '../automation/automation.module.js';
import { HistoryModule } from '../history/history.module.js';
import { PortabilityModule } from '../portability/portability.module.js';
import { RecordsModule } from '../records/records.module.js';
import { ActivityController } from './activity.controller.js';
import { WorkspaceActivityView } from './workspace-activity.js';

/** The Activity Timeline, API side: a view over History's entries and their records (ADR 0008). */
@Module({
  imports: [AutomationModule, HistoryModule, PortabilityModule, RecordsModule],
  controllers: [ActivityController],
  providers: [WorkspaceActivityView],
})
export class ActivityModule {}
