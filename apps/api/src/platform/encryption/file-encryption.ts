import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  type CipherGCM,
  type DecipherGCM,
} from 'node:crypto';
import { Transform, type TransformCallback } from 'node:stream';

/**
 * A file is encrypted in segments, each authenticated on its own, so it streams in both
 * directions and no byte is passed on before it has been checked. Its own key is derived from
 * the Workspace key and a random salt, so segment numbers can serve as nonces; the last
 * segment is marked as such, so a file cut short never reads as whole.
 */
const ALGORITHM = 'aes-256-gcm';
const FORMAT_VERSION = 1;
const VERSION_BYTES = 1;
const SALT_BYTES = 32;
const HEADER_BYTES = VERSION_BYTES + SALT_BYTES;
const SEGMENT_BYTES = 64 * 1024;
const TAG_BYTES = 16;
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const FILE_KEY_INFO = 'omniva file segments v1';
/** A nonce is the segment number, then a byte that marks the last segment. */
const SEGMENT_NUMBER_BYTES = 8;
const LAST_SEGMENT_FLAG_BYTES = 1;
const LAST_SEGMENT = 1;

/** How many bytes a file of `plainBytes` takes once encrypted. */
export function encryptedSizeOf(plainBytes: number): number {
  const segments = Math.max(1, Math.ceil(plainBytes / SEGMENT_BYTES));
  return HEADER_BYTES + plainBytes + segments * TAG_BYTES;
}

/** Encrypts the bytes that pass through with the key. */
export function encryptingStream(workspaceKey: Uint8Array): Transform {
  const salt = randomBytes(SALT_BYTES);
  return new SegmentEncryption(
    fileKeyOf(workspaceKey, salt),
    Buffer.concat([Buffer.of(FORMAT_VERSION), salt]),
  );
}

/** Decrypts what `encryptingStream` made with the key; fails on anything altered or cut short. */
export function decryptingStream(workspaceKey: Uint8Array): Transform {
  return new SegmentDecryption(workspaceKey);
}

function fileKeyOf(workspaceKey: Uint8Array, salt: Uint8Array): Buffer {
  return Buffer.from(hkdfSync('sha256', workspaceKey, salt, FILE_KEY_INFO, KEY_BYTES));
}

function nonceOf(segment: number, isLast: boolean): Buffer {
  const nonce = Buffer.alloc(NONCE_BYTES);
  const flagAt = NONCE_BYTES - LAST_SEGMENT_FLAG_BYTES;
  nonce.writeBigUInt64BE(BigInt(segment), flagAt - SEGMENT_NUMBER_BYTES);
  nonce[flagAt] = isLast ? LAST_SEGMENT : 0;
  return nonce;
}

class SegmentEncryption extends Transform {
  private pending = Buffer.alloc(0);
  private segment = 0;

  constructor(
    private readonly fileKey: Buffer,
    header: Buffer,
  ) {
    super();
    this.push(header);
  }

  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.pending = Buffer.concat([this.pending, chunk]);
    // A segment goes out only once more bytes follow it, so the last one can be marked last.
    while (this.pending.length > SEGMENT_BYTES) {
      this.push(this.sealed(this.pending.subarray(0, SEGMENT_BYTES), false));
      this.pending = this.pending.subarray(SEGMENT_BYTES);
    }
    done();
  }

  override _flush(done: TransformCallback): void {
    this.push(this.sealed(this.pending, true));
    done();
  }

  private sealed(plaintext: Buffer, isLast: boolean): Buffer {
    const cipher: CipherGCM = createCipheriv(
      ALGORITHM,
      this.fileKey,
      nonceOf(this.segment, isLast),
    );
    this.segment += 1;
    return Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  }
}

class SegmentDecryption extends Transform {
  private pending = Buffer.alloc(0);
  private fileKey: Buffer | undefined;
  private segment = 0;

  constructor(private readonly workspaceKey: Uint8Array) {
    super();
  }

  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.pending = Buffer.concat([this.pending, chunk]);
    try {
      this.openWhole();
      done();
    } catch (error) {
      done(error as Error);
    }
  }

  override _flush(done: TransformCallback): void {
    try {
      if (this.fileKey === undefined || this.pending.length < TAG_BYTES) {
        throw new Error('The encrypted file is cut short.');
      }
      this.push(this.opened(this.pending, true));
      done();
    } catch (error) {
      done(error as Error);
    }
  }

  /** Opens every segment that more bytes follow; the last waits for the end of the stream. */
  private openWhole(): void {
    if (this.fileKey === undefined) {
      if (this.pending.length < HEADER_BYTES) return;
      if (this.pending[0] !== FORMAT_VERSION) throw new Error('Not a file this version reads.');
      this.fileKey = fileKeyOf(
        this.workspaceKey,
        this.pending.subarray(VERSION_BYTES, HEADER_BYTES),
      );
      this.pending = this.pending.subarray(HEADER_BYTES);
    }
    const sealedSegment = SEGMENT_BYTES + TAG_BYTES;
    while (this.pending.length > sealedSegment) {
      this.push(this.opened(this.pending.subarray(0, sealedSegment), false));
      this.pending = this.pending.subarray(sealedSegment);
    }
  }

  private opened(sealed: Buffer, isLast: boolean): Buffer {
    if (this.fileKey === undefined) throw new Error('The encrypted file has no header.');
    const decipher: DecipherGCM = createDecipheriv(
      ALGORITHM,
      this.fileKey,
      nonceOf(this.segment, isLast),
    );
    this.segment += 1;
    decipher.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES));
    return Buffer.concat([
      decipher.update(sealed.subarray(0, sealed.length - TAG_BYTES)),
      decipher.final(),
    ]);
  }
}
