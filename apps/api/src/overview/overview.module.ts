import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module.js';
import { RecordsModule } from '../records/records.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { AreaCards } from './area-cards.js';
import { WorkspaceCalendar } from './calendar.js';
import { CalendarController } from './calendar.controller.js';
import { OverviewDecisions } from './overview-decisions.js';
import { OverviewOfWorkspace } from './overview.js';
import { OverviewController } from './overview.controller.js';

/**
 * The Overview and the calendar, API side: views over what records, their Key dates and the
 * Activity Timeline already hold (ADR 0008), plus each user's arrangement of area cards.
 */
@Module({
  imports: [HistoryModule, RecordsModule, RemindersModule],
  controllers: [OverviewController, CalendarController],
  providers: [AreaCards, OverviewDecisions, OverviewOfWorkspace, WorkspaceCalendar],
  exports: [WorkspaceCalendar],
})
export class OverviewModule {}
