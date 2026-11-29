import type { Readable } from 'node:stream';

/** How a signed link presents the file in the browser that follows it. */
export interface SignedLinkOptions {
  /** `inline` shows the file in the page; `attachment` makes the browser save it. */
  readonly disposition: 'inline' | 'attachment';
  /** The name a saved copy gets. */
  readonly fileName: string;
  /** The type the storage answers with, in place of the one the object was stored under. */
  readonly mediaType: string;
  readonly expiresInSeconds: number;
}

/**
 * Where the bytes of uploaded files are kept, apart from the database (spec, D5): MinIO
 * locally and Cloudflare R2 in production, both reached through the S3 API. Objects are named
 * by random keys only; the port never sees a file's name except to name a saved copy. Also the
 * DI token.
 */
export abstract class FileStorage {
  /** Stores exactly `sizeBytes` bytes of the stream under the key. */
  abstract put(key: string, body: Readable, sizeBytes: number): Promise<void>;

  /** The object's bytes. */
  abstract read(key: string): Promise<Readable>;

  /** Removes the object; removing one that is already gone is not an error. */
  abstract remove(key: string): Promise<void>;

  /**
   * A link a browser can fetch the object from, with no session, until it expires. Made for
   * the storage address browsers reach.
   */
  abstract signedLink(key: string, options: SignedLinkOptions): Promise<string>;
}
