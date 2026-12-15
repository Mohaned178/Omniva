import { Global, Module } from '@nestjs/common';
import { UndoableAutomaticChanges } from '../records/undoable-automatic-changes.js';
import { RecordsModule } from '../records/records.module.js';
import { AutomaticChangeLog } from './automatic-change-log.js';
import { AutomaticChangeUndo } from './automatic-change-undo.js';
import { AutomaticChangesController } from './automatic-changes.controller.js';
import { UndoableChanges } from './undoable-changes.js';

/**
 * Automation, API side (ADR 0006): undoing the changes Omniva made on its own. Global so that it
 * can answer Records' `UndoableAutomaticChanges` port, which Records cannot import this module for.
 */
@Global()
@Module({
  imports: [RecordsModule],
  controllers: [AutomaticChangesController],
  providers: [
    AutomaticChangeLog,
    AutomaticChangeUndo,
    UndoableChanges,
    { provide: UndoableAutomaticChanges, useExisting: UndoableChanges },
  ],
  exports: [AutomaticChangeLog, UndoableAutomaticChanges],
})
export class AutomationModule {}
