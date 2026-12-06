import { Module } from '@nestjs/common';
import { ExportedFiles } from './exported-files.js';
import { FileRemovalHandler } from './removal/file-removal-handler.js';
import { FileScanHandler } from './scan/file-scan-handler.js';
import { FileScans } from './scan/file-scans.js';

/**
 * Files, worker side: scans each uploaded file before it becomes available, and takes the
 * bytes of deleted files out of object storage.
 */
@Module({
  providers: [ExportedFiles, FileRemovalHandler, FileScanHandler, FileScans],
  exports: [ExportedFiles],
})
export class FilesWorkerModule {}
