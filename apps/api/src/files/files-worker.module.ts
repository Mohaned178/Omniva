import { Module } from '@nestjs/common';
import { ExportedFiles } from './exported-files.js';
import { FileScanHandler } from './scan/file-scan-handler.js';
import { FileScans } from './scan/file-scans.js';

/** Files, worker side: scans each uploaded file before it becomes available. */
@Module({
  providers: [ExportedFiles, FileScanHandler, FileScans],
  exports: [ExportedFiles],
})
export class FilesWorkerModule {}
