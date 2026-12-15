/** A secret made by `openssl rand -base64 48` is 48 bytes; 32 is the least that holds up. */
export const MIN_SECRET_BYTES = 32;
/** A random secret uses most of its alphabet; one that repeats a few characters does not. */
const MIN_DISTINCT_CHARACTERS = 12;
/** 32 random bytes hold about 30 distinct values; a hand-typed key holds far fewer. */
const MIN_DISTINCT_KEY_BYTES = 20;
const FIRST_PRINTABLE_BYTE = 0x20;
const LAST_PRINTABLE_BYTE = 0x7e;
/**
 * Words of the example values and of the placeholders people forget to replace. Each is long
 * enough that a random secret all but never contains one.
 */
const PLACEHOLDER_WORDS = [
  'change',
  'example',
  'placeholder',
  'password',
  'secret',
  'development',
  'deployed',
  'replace',
  'omniva',
  'xxxxxx',
];

/**
 * Whether a signing secret is too short, too regular or an obvious placeholder, such as the
 * one in `.env.example`, to protect a deployed environment.
 */
export function isWeakAuthSecret(secret: string): boolean {
  if (Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) return true;
  const lowerCase = secret.toLowerCase();
  if (PLACEHOLDER_WORDS.some((word) => lowerCase.includes(word))) return true;
  return new Set(secret).size < MIN_DISTINCT_CHARACTERS;
}

/**
 * Whether a master key is one somebody typed rather than drew from a random source: all
 * printable text, as the key of `.env.example` is, or a few byte values repeated.
 */
export function isWeakMasterKey(key: Buffer): boolean {
  const isAllText = key.every(
    (byte) => byte >= FIRST_PRINTABLE_BYTE && byte <= LAST_PRINTABLE_BYTE,
  );
  return isAllText || new Set(key).size < MIN_DISTINCT_KEY_BYTES;
}
