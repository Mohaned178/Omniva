import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { CoverFileRefused } from './errors/cover-file-refused.js';

/** The record and file a Cover photo is chosen for. */
export interface CoverFileChoice {
  readonly workspaceId: string;
  readonly recordId: string;
  readonly fileId: string;
}

/**
 * Whether the file can be the record's Cover photo, inside the caller's transaction: an available
 * image attached to that record. The rule holds the file's row until the caller commits, so it
 * cannot be moved to another record in between.
 */
export type CoverFileCheck = (
  transaction: DatabaseTransaction,
  choice: CoverFileChoice,
) => Promise<boolean>;

/**
 * What decides which files can be a record's Cover photo (GLOSSARY.md). Files knows what a file
 * is and registers the rule at start-up, so Records core never needs to import Files
 * (CODING_STANDARDS §2, §3).
 */
@Injectable()
export class CoverPhotoFiles {
  private rule: CoverFileCheck | undefined;

  register(rule: CoverFileCheck): void {
    this.rule = rule;
  }

  /** Fails with CoverFileRefused unless the file can be the record's Cover photo. */
  async require(transaction: DatabaseTransaction, choice: CoverFileChoice): Promise<void> {
    if (this.rule === undefined || !(await this.rule(transaction, choice))) {
      throw new CoverFileRefused('That file cannot be the header picture.');
    }
  }
}
