import type { Readable } from 'node:stream';

/**
 * Where the bytes of uploaded files are kept, apart from the database (spec, D5): MinIO
 * locally and Cloudflare R2 in production, both reached through the S3 API. Objects are named
 * by random keys only, and hold only encrypted bytes (EncryptedFileStorage). Also the DI token.
 */
export abstract class FileStorage {
  /** Stores exactly `sizeBytes` bytes of the stream under the key. */
  abstract put(key: string, body: Readable, sizeBytes: number): Promise<void>;

  /** The object's bytes. */
  abstract read(key: string): Promise<Readable>;

  /** Removes the object; removing one that is already gone is not an error. */
  abstract remove(key: string): Promise<void>;

  /** Removes every object whose key starts with the prefix; none there is not an error. */
  abstract removeAllUnder(prefix: string): Promise<void>;
}
