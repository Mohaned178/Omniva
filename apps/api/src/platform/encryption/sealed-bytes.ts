import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
/** The first byte of every sealed value, so a later format can be told apart. */
const FORMAT_VERSION = 1;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const VERSION_BYTES = 1;
const HEADER_BYTES = VERSION_BYTES + NONCE_BYTES;

/**
 * Encrypts and authenticates a short value with the key. `context` says what the value is
 * (`record <id> sensitive fields`), so a sealed value moved anywhere else no longer opens.
 */
export function sealBytes(key: Uint8Array, plaintext: Uint8Array, context: string): Buffer {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.of(FORMAT_VERSION), nonce, ciphertext, cipher.getAuthTag()]);
}

/** The value `sealBytes` sealed with this key and context; throws on any other key, context or byte. */
export function openBytes(key: Uint8Array, sealed: Uint8Array, context: string): Buffer {
  const bytes = Buffer.from(sealed);
  if (bytes.length < HEADER_BYTES + TAG_BYTES || bytes[0] !== FORMAT_VERSION) {
    throw new Error('The sealed value is not in a format this version reads.');
  }
  const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(VERSION_BYTES, HEADER_BYTES));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
  return Buffer.concat([
    decipher.update(bytes.subarray(HEADER_BYTES, bytes.length - TAG_BYTES)),
    decipher.final(),
  ]);
}
