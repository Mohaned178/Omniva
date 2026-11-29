import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { AutomaticChangeLog } from './automatic-change-log.js';
import { AutomaticChangeUndo } from './automatic-change-undo.js';
import { AutomaticChangesController } from './automatic-changes.controller.js';

/** Automation, API side (ADR 0006): undoing the changes Omniva made on its own. */
@Module({
  imports: [RecordsModule],
  controllers: [AutomaticChangesController],
  providers: [AutomaticChangeLog, AutomaticChangeUndo],
  exports: [AutomaticChangeLog],
})
export class AutomationModule {}
