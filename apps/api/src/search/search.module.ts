import { Module } from '@nestjs/common';
import { CaptureModule } from '../capture/capture.module.js';
import { FilesModule } from '../files/files.module.js';
import { RecordsModule } from '../records/records.module.js';
import { SearchController } from './search.controller.js';
import { Searching } from './searching.js';
import { SmartViewsController } from './smart-views.controller.js';
import { SmartViews } from './smart-views.js';

/**
 * Search: finding records and Captures by their words, and the smart views a member saves
 * (ADR 0006). It asks the modules that own the data and stores no index of its own, so it is
 * never out of date and a deletion leaves nothing behind in it (ADR 0008).
 */
@Module({
  imports: [CaptureModule, FilesModule, RecordsModule],
  controllers: [SearchController, SmartViewsController],
  providers: [Searching, SmartViews],
})
export class SearchModule {}
