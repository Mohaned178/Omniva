import { Module } from '@nestjs/common';
import { CaptureWorkerModule } from '../capture/capture-worker.module.js';
import { FilesWorkerModule } from '../files/files-worker.module.js';
import { RecordsWorkerModule } from '../records/records-worker.module.js';
import { FullExportBuilder } from './full-export/full-export-builder.js';
import { FullExportHandler } from './full-export/full-export-handler.js';
import { FullExportJobRunner } from './full-export/full-export-job.js';
import { FullExportSweep } from './full-export/full-export-sweep.js';

/** Portability, worker side: makes each requested export and clears the ones past their time. */
@Module({
  imports: [CaptureWorkerModule, FilesWorkerModule, RecordsWorkerModule],
  providers: [FullExportBuilder, FullExportHandler, FullExportJobRunner, FullExportSweep],
})
export class PortabilityWorkerModule {}
