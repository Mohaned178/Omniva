import { Module } from '@nestjs/common';
import { FileScanHandler } from './scan/file-scan-handler.js';
import { FileScans } from './scan/file-scans.js';

/** Files, worker side: scans each uploaded file before it becomes available. */
@Module({
  providers: [FileScanHandler, FileScans],
})
export class FilesWorkerModule {}
