import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { CaptureFiles } from './capture-files.js';
import { DocumentPacks } from './document-packs.js';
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
    CaptureFiles,
    DocumentPacks,
    FileAttachments,
    FileLibrary,
    FileLinks,
    FileScanDeclaration,
    FileUploads,
    InboundFiles,
  ],
  exports: [CaptureFiles, InboundFiles],
})
export class FilesModule {}
