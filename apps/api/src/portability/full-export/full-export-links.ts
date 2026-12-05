import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { FileLink, FullExportContentQuery } from '@omniva/schemas';
import { Clock } from '../../platform/clock/clock.js';
import { AppConfig } from '../../platform/config/app-config.js';
import { FullExportLinkRefused } from './errors/full-export-link-refused.js';
import { FULL_EXPORT_LINK_LIFE_SECONDS } from './full-export-policy.js';

const MS_PER_SECOND = 1000;
/** Its own label, so a file link's signature can never open an export, nor the reverse. */
const LINK_KEY_INFO = 'omniva full export links v1';
const LINK_KEY_BYTES = 32;

export interface LinkedExport {
  readonly workspaceId: string;
  readonly exportId: string;
}

/**
 * Short-lived download links to a ready export, which the API serves decrypted (ADR 0013). A
 * link works only with the owner's session, until it expires, for the export it was made for.
 */
@Injectable()
export class FullExportLinks {
  private readonly signingKey: Buffer;
  private readonly apiPublicUrl: string;

  constructor(
    config: AppConfig,
    private readonly clock: Clock,
  ) {
    this.signingKey = Buffer.from(
      hkdfSync('sha256', config.authSecret, '', LINK_KEY_INFO, LINK_KEY_BYTES),
    );
    this.apiPublicUrl = config.apiPublicUrl;
  }

  linkTo(target: LinkedExport): FileLink {
    const expires =
      Math.floor(this.clock.now().getTime() / MS_PER_SECOND) + FULL_EXPORT_LINK_LIFE_SECONDS;
    const url = new URL(
      `/v1/workspaces/${target.workspaceId}/exports/${target.exportId}/content`,
      this.apiPublicUrl,
    );
    url.search = new URLSearchParams({
      expires: String(expires),
      signature: this.signatureOf(target, expires),
    }).toString();
    return { url: url.toString(), expiresInSeconds: FULL_EXPORT_LINK_LIFE_SECONDS };
  }

  /** Refuses a link that has expired, or that was altered or made for another export. */
  assertValid(target: LinkedExport, query: FullExportContentQuery): void {
    const isExpired = query.expires * MS_PER_SECOND <= this.clock.now().getTime();
    const expected = Buffer.from(this.signatureOf(target, query.expires));
    const given = Buffer.from(query.signature);
    const isSigned = given.length === expected.length && timingSafeEqual(given, expected);
    if (isExpired || !isSigned) {
      throw new FullExportLinkRefused('This link has expired or is not valid.');
    }
  }

  private signatureOf({ workspaceId, exportId }: LinkedExport, expires: number): string {
    return createHmac('sha256', this.signingKey)
      .update([workspaceId, exportId, String(expires)].join('\n'))
      .digest('base64url');
  }
}
