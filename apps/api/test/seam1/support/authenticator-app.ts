import { createHmac } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BITS_PER_BASE32_CHARACTER = 5;
const BITS_PER_BYTE = 8;
/** RFC 6238 defaults, which every authenticator app uses unless told otherwise. */
const PERIOD_SECONDS = 30;
const DIGITS = 6;
const MS_PER_SECOND = 1000;

/**
 * An authenticator app on the user's phone: given the setup link Omniva shows, it shows the
 * code for now (RFC 6238). Codes run on real time, as the user's phone does.
 */
export class AuthenticatorApp {
  private readonly key: Buffer;

  constructor(setupUri: string) {
    const secret = new URL(setupUri).searchParams.get('secret');
    if (secret === null) throw new Error('The setup link has no secret');
    this.key = decodeBase32(secret);
  }

  /** The code the app shows now. */
  code(): string {
    return this.codeAt(Date.now());
  }

  /** A code the app showed long ago, which no longer works. */
  staleCode(): string {
    return this.codeAt(Date.now() - 10 * PERIOD_SECONDS * MS_PER_SECOND);
  }

  private codeAt(milliseconds: number): string {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(milliseconds / (PERIOD_SECONDS * MS_PER_SECOND))));
    const digest = createHmac('sha1', this.key).update(counter).digest();
    const offset = (digest.at(-1) ?? 0) & 0x0f;
    const binary = digest.readUInt32BE(offset) & 0x7fffffff;
    return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
  }
}

function decodeBase32(text: string): Buffer {
  let bits = '';
  for (const character of text.toUpperCase().replace(/=+$/, '')) {
    const value = BASE32_ALPHABET.indexOf(character);
    if (value < 0) throw new Error('The secret is not Base32');
    bits += value.toString(2).padStart(BITS_PER_BASE32_CHARACTER, '0');
  }
  const bytes: number[] = [];
  for (let start = 0; start + BITS_PER_BYTE <= bits.length; start += BITS_PER_BYTE) {
    bytes.push(Number.parseInt(bits.slice(start, start + BITS_PER_BYTE), 2));
  }
  return Buffer.from(bytes);
}
