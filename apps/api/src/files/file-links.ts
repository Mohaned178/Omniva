import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { FileContentQuery, FileDisposition, FileLink } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { AppConfig } from '../platform/config/app-config.js';
import { FileLinkRefused } from './errors/file-link-refused.js';

/**
 * How long a link works. Short, so a link that leaks (in history, a screenshot or a forwarded
 * message) soon stops opening the file; the web app asks for a fresh one each time.
 */
export const FILE_LINK_LIFE_SECONDS = 300;
const MS_PER_SECOND = 1000;
const LINK_KEY_INFO = 'omniva file links v1';
const LINK_KEY_BYTES = 32;

/** The file a link opens, and how. */
export interface LinkedFile {
  readonly workspaceId: string;
  readonly fileId: string;
  readonly disposition: FileDisposition;
}

/**
 * Short-lived links to a file's bytes, which the API serves decrypted (ADR 0013): storage
 * holds only encrypted bytes, so a link straight to it would open nothing. A link works only
 * with the member's session, until it expires, for the file and presentation it was made for.
 */
@Injectable()
export class FileLinks {
  private readonly signingKey: Buffer;
  private readonly apiPublicUrl: string;

  constructor(
    config: AppConfig,
    private readonly clock: Clock,
  ) {
    // A key of its own, derived from the API's secret, so a link's signature proves nothing else.
    this.signingKey = Buffer.from(
      hkdfSync('sha256', config.authSecret, '', LINK_KEY_INFO, LINK_KEY_BYTES),
    );
    this.apiPublicUrl = config.apiPublicUrl;
  }

  linkTo(file: LinkedFile): FileLink {
    const expires = Math.floor(this.clock.now().getTime() / MS_PER_SECOND) + FILE_LINK_LIFE_SECONDS;
    const url = new URL(
      `/v1/workspaces/${file.workspaceId}/files/${file.fileId}/content`,
      this.apiPublicUrl,
    );
    url.search = new URLSearchParams({
      disposition: file.disposition,
      expires: String(expires),
      signature: this.signatureOf(file, expires),
    }).toString();
    return { url: url.toString(), expiresInSeconds: FILE_LINK_LIFE_SECONDS };
  }

  /** Refuses a link that has expired, or that was altered or made for another file. */
  assertValid(file: Omit<LinkedFile, 'disposition'>, query: FileContentQuery): void {
    const isExpired = query.expires * MS_PER_SECOND <= this.clock.now().getTime();
    const expected = Buffer.from(
      this.signatureOf({ ...file, disposition: query.disposition }, query.expires),
    );
    const given = Buffer.from(query.signature);
    const isSigned = given.length === expected.length && timingSafeEqual(given, expected);
    if (isExpired || !isSigned) throw new FileLinkRefused('This link has expired or is not valid.');
  }

  private signatureOf({ workspaceId, fileId, disposition }: LinkedFile, expires: number): string {
    return createHmac('sha256', this.signingKey)
      .update([workspaceId, fileId, disposition, String(expires)].join('\n'))
      .digest('base64url');
  }
}
