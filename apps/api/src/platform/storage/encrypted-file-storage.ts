import { Injectable } from '@nestjs/common';
import { pipeline, type Readable } from 'node:stream';
import {
  decryptingStream,
  encryptedSizeOf,
  encryptingStream,
} from '../encryption/file-encryption.js';
import { KeyHolder } from '../encryption/key-holder.js';
import { FileStorage } from './file-storage.js';

/**
 * Files' bytes, encrypted with their workspace's key before they leave the process and
 * decrypted as they are read back (ADR 0013). It joins the two halves of the Vault seam: the
 * KeyHolder decides who holds the key, the FileStorage where the encrypted bytes are kept.
 * The storage never sees a byte in the clear.
 */
@Injectable()
export class EncryptedFileStorage {
  constructor(
    private readonly keys: KeyHolder,
    private readonly storage: FileStorage,
  ) {}

  /**
   * Encrypts and stores exactly `sizeBytes` bytes of the stream. A stream that fails, as one
   * of the wrong size does, fails the storing.
   */
  async put(
    workspaceId: string,
    objectKey: string,
    body: Readable,
    sizeBytes: number,
  ): Promise<void> {
    const encrypting = encryptingStream(await this.keys.keyFor(workspaceId));
    // `pipeline` passes a failure of the body on to the storage through `encrypting`.
    pipeline(body, encrypting, ignoreHandledFailure);
    await this.storage.put(objectKey, encrypting, encryptedSizeOf(sizeBytes));
  }

  /** The file's bytes in the clear; the stream fails if a stored byte was altered or cut off. */
  async read(workspaceId: string, objectKey: string): Promise<Readable> {
    const key = await this.keys.keyFor(workspaceId);
    const decrypting = decryptingStream(key);
    pipeline(await this.storage.read(objectKey), decrypting, ignoreHandledFailure);
    return decrypting;
  }

  /** Removes the object; removing one that is already gone is not an error. */
  remove(objectKey: string): Promise<void> {
    return this.storage.remove(objectKey);
  }
}

/** Whoever reads the stream sees the failure; `pipeline` only needs to be told to stop. */
function ignoreHandledFailure(): void {
  return undefined;
}
