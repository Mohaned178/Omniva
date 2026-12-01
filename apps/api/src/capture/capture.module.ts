import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { RecordsModule } from '../records/records.module.js';
import { CaptureSorting } from './capture-sorting.js';
import { Captures } from './captures.js';
import { CapturesController } from './captures.controller.js';

/** Capture & Ingestion: raw input waiting in the Inbox until it is sorted (ADR 0005, ADR 0006). */
@Module({
  imports: [FilesModule, RecordsModule],
  controllers: [CapturesController],
  providers: [CaptureSorting, Captures],
})
export class CaptureModule {}
