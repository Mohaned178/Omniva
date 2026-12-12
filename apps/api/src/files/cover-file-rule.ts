import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import type { CoverFileChoice } from '../records/cover-photo-files.js';

/** The preview types that are pictures: a PDF has a preview but is no header picture. */
const IMAGE_PREVIEW_PREFIX = 'image/';

/** Files' answer to Records core on which files can be a record's Cover photo (GLOSSARY.md). */
@Injectable()
export class CoverFileRule {
  /**
   * Whether the file is attached to the record, has passed its scan and is an image by what the
   * scan found in its bytes. The file's row stays locked until the caller commits, so attaching
   * the file elsewhere waits for the choice to be saved, and then clears it.
   */
  async allows(
    transaction: DatabaseTransaction,
    { workspaceId, recordId, fileId }: CoverFileChoice,
  ): Promise<boolean> {
    const [file] = await transaction.$queryRaw<
      { recordId: string | null; status: string; previewType: string | null }[]
    >`
      SELECT record_id AS "recordId", status::text AS status, preview_type AS "previewType"
      FROM stored_file WHERE workspace_id = ${workspaceId} AND id = ${fileId} FOR SHARE`;
    return (
      file?.recordId === recordId &&
      file.status === 'available' &&
      file.previewType?.startsWith(IMAGE_PREVIEW_PREFIX) === true
    );
  }
}
