import { Injectable } from '@nestjs/common';
import { zipSync, type Zippable } from 'fflate';
import {
  FULL_EXPORT_FORMAT,
  FULL_EXPORT_FORMAT_VERSION,
  type ExportedFile,
  type FullExportDocument,
} from '@omniva/schemas';
import { ExportedCaptures } from '../../capture/exported-captures.js';
import { ExportedFiles, type ExportedFileRow } from '../../files/exported-files.js';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { EncryptedFileStorage } from '../../platform/storage/encrypted-file-storage.js';
import { builtInTypeDefinition } from '../../life-modules/built-in-packs.js';
import { RecordExport } from '../../records/record-export.js';
import { fullExportReadme } from './full-export-readme.js';
import { recordCsvs } from './record-csvs.js';

const TOP_FOLDER = 'omniva-export';
/** Reading every row of a workspace takes longer than the few queries a request makes. */
const READ_TIMEOUT_MS = 120_000;
const LAST_CONTROL_CHARACTER = 0x1f;
const DELETE_CHARACTER = 0x7f;
const ONLY_DOTS = /^\.+$/;

/**
 * Makes a workspace's Full export (GLOSSARY.md): one ZIP of everything, read from the records
 * themselves, so a record deleted or changed is deleted or changed in the next export (ADR 0008,
 * ADR 0004). Safe to run again: it makes the same ZIP of what is there.
 */
@Injectable()
export class FullExportBuilder {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly storage: EncryptedFileStorage,
    private readonly clock: Clock,
    private readonly records: RecordExport,
    private readonly files: ExportedFiles,
    private readonly captures: ExportedCaptures,
  ) {}

  async build(workspaceId: string): Promise<Uint8Array> {
    const exportedAt = this.clock.now().toISOString();
    const held = await this.database.$scopedTransaction(
      { workspaceId },
      async (transaction) => ({
        records: await this.records.allIn(transaction, workspaceId),
        files: await this.files.availableIn(transaction, workspaceId),
        captures: await this.captures.allIn(transaction, workspaceId),
      }),
      { timeoutMs: READ_TIMEOUT_MS },
    );

    const placed = placedFiles(this.files, held.files);
    const document: FullExportDocument = {
      format: FULL_EXPORT_FORMAT,
      version: FULL_EXPORT_FORMAT_VERSION,
      exportedAt,
      customTypes: [...held.records.customTypes],
      records: [...held.records.records],
      links: held.records.links.map((link) => ({
        ...link,
        createdAt: link.createdAt.toISOString(),
      })),
      captures: held.captures.map((capture) => ({
        id: capture.id,
        text: capture.text,
        hintRecordId: capture.hintRecordId,
        dateHint: capture.dateHint,
        capturedAt: capture.capturedAt.toISOString(),
        sortedAt: capture.sortedAt?.toISOString() ?? null,
        sortedRecordId: capture.sortedRecordId,
        email:
          capture.emailSender === null
            ? null
            : { sender: capture.emailSender, subject: capture.emailSubject ?? '' },
      })),
      files: placed.map(({ file, path }) => exportedFileOf(file, path)),
    };

    const entries: Zippable = {
      [`${TOP_FOLDER}/README.txt`]: utf8(fullExportReadme(exportedAt)),
      [`${TOP_FOLDER}/omniva-export.json`]: utf8(JSON.stringify(document, null, 2)),
    };
    const types = { customTypes: held.records.customTypes, builtIn: builtInTypeDefinition };
    for (const { fileName, csv } of recordCsvs(held.records.records, types)) {
      entries[`${TOP_FOLDER}/csv/${fileName}`] = utf8(csv);
    }
    // Files are mostly compressed already, so they are stored as they are.
    for (const { file, path } of placed) {
      const bytes = await this.bytesOf(workspaceId, file);
      entries[`${TOP_FOLDER}/${path}`] = [bytes, { level: 0 }];
    }
    return zipSync(entries);
  }

  private async bytesOf(workspaceId: string, file: ExportedFileRow): Promise<Uint8Array> {
    const chunks: Buffer[] = [];
    for await (const chunk of await this.storage.read(workspaceId, file.objectKey)) {
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  }
}

interface PlacedFile {
  readonly file: ExportedFileRow;
  readonly path: string;
}

/** Each file's place in the ZIP: in the folder of its record or Capture, under a name of its own. */
function placedFiles(
  exportedFiles: ExportedFiles,
  files: readonly ExportedFileRow[],
): readonly PlacedFile[] {
  const byFolder = new Map<string, { file: ExportedFileRow; name: string }[]>();
  for (const file of files) {
    const folder = folderOf(file);
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), { file, name: safeNameOf(file.name) }]);
  }
  return [...byFolder].flatMap(([folder, inFolder]) =>
    exportedFiles.withEntryNames(inFolder).map(({ file, entryName }) => ({
      file,
      path: `${folder}/${entryName}`,
    })),
  );
}

function folderOf({ recordId, captureId }: ExportedFileRow): string {
  if (recordId !== null) return `files/${recordId}`;
  if (captureId !== null) return `files/captures/${captureId}`;
  return 'files/unattached';
}

/** A name that cannot step out of its folder or hold anything an extractor would act on. */
function safeNameOf(name: string): string {
  const cleaned = Array.from(name, (character) => (isControl(character) ? '_' : character))
    .join('')
    .trim();
  return ONLY_DOTS.test(cleaned) ? '_' : cleaned;
}

function isControl(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return code <= LAST_CONTROL_CHARACTER || code === DELETE_CHARACTER;
}

function exportedFileOf(file: ExportedFileRow, path: string): ExportedFile {
  return {
    id: file.id,
    name: file.name,
    mediaType: file.mediaType,
    sizeBytes: file.sizeBytes,
    uploadedAt: file.uploadedAt.toISOString(),
    recordId: file.recordId,
    captureId: file.captureId,
    path,
  };
}

function utf8(text: string): Uint8Array {
  return Buffer.from(text, 'utf8');
}
