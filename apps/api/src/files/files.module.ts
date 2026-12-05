import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { AttachedFiles } from './attached-files.js';
import { CaptureFiles } from './capture-files.js';
import { DocumentPacks } from './document-packs.js';
import { ExportedFiles } from './exported-files.js';
import { FileAttachments } from './file-attachments.js';
import { FileLibrary } from './file-library.js';
import { FileLinks } from './file-links.js';
import { FileUploads } from './file-uploads.js';
import { InboundFiles } from './inbound-files.js';
import { FileScanDeclaration } from './scan/file-scan-declaration.js';
import { FilesController } from './files.controller.js';

/** Files: uploaded files, kept apart from the database and scanned before use (ADR 0006). */
@Module({
  imports: [RecordsModule],
  controllers: [FilesController],
  providers: [
    AttachedFiles,
    CaptureFiles,
    DocumentPacks,
    ExportedFiles,
    FileAttachments,
    FileLibrary,
    FileLinks,
    FileScanDeclaration,
    FileUploads,
    InboundFiles,
  ],
  exports: [AttachedFiles, CaptureFiles, ExportedFiles, InboundFiles],
})
export class FilesModule {}
