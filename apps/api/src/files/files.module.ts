import { Module, type OnModuleInit } from '@nestjs/common';
import { RecordDeletionSteps } from '../records/record-deletion-steps.js';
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
import { FileRemovals } from './removal/file-removals.js';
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
    FileRemovals,
    FileScanDeclaration,
    FileUploads,
    InboundFiles,
  ],
  exports: [AttachedFiles, CaptureFiles, ExportedFiles, FileRemovals, InboundFiles],
})
export class FilesModule implements OnModuleInit {
  constructor(
    private readonly deletionSteps: RecordDeletionSteps,
    private readonly removals: FileRemovals,
  ) {}

  /** A deleted record's files go with it, their bytes too (GLOSSARY.md, Deletion). */
  onModuleInit(): void {
    this.deletionSteps.register((transaction, { workspaceId, recordId }) =>
      this.removals.removeFilesOfRecordIn(transaction, workspaceId, recordId),
    );
  }
}
