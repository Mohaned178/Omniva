import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { z } from 'zod';

/** The WebAuthn options a browser receives from the API, as much of them as this reads. */
const CeremonyOptionsSchema = z.object({
  challenge: z.string(),
  rp: z.object({ id: z.string().optional() }).optional(),
  rpId: z.string().optional(),
});
type CeremonyOptions = Readonly<Record<string, unknown>> | undefined;

/** Authenticator data flags (WebAuthn §6.1): the user was present and verified. */
const USER_PRESENT = 0x01;
const USER_VERIFIED = 0x04;
const ATTESTED_CREDENTIAL_DATA = 0x40;
/** An authenticator that keeps its model private reports an all-zero AAGUID. */
const ANONYMOUS_AAGUID = Buffer.alloc(16);
/** COSE (RFC 9053): an EC2 key on P-256, for ES256 signatures. */
const COSE_KEY_TYPE = 1;
const COSE_ALGORITHM = 3;
const COSE_CURVE = -1;
const COSE_X = -2;
const COSE_Y = -3;
const COSE_KEY_TYPE_EC2 = 2;
const COSE_ALGORITHM_ES256 = -7;
const COSE_CURVE_P256 = 1;

/**
 * A Passkey held by a password manager on the user's device: it answers the browser's WebAuthn
 * ceremonies as a real authenticator does (attestation "none", ES256), so the API verifies
 * real signatures. It runs at the web app's origin, where the ceremonies take place.
 */
export class SoftwarePasskey {
  private readonly credentialId = randomBytes(32);
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private signCount = 0;

  constructor(private readonly origin: string) {
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.privateKey = pair.privateKey;
    this.publicKey = pair.publicKey;
  }

  /** The browser's answer to registration options: a new credential for the relying party. */
  register(options: CeremonyOptions): Record<string, unknown> {
    const { rp, challenge } = CeremonyOptionsSchema.parse(options);
    const rpId = rp?.id ?? new URL(this.origin).hostname;
    const authenticatorData = Buffer.concat([
      rpIdHash(rpId),
      Buffer.from([USER_PRESENT | USER_VERIFIED | ATTESTED_CREDENTIAL_DATA]),
      uint32(this.signCount),
      ANONYMOUS_AAGUID,
      uint16(this.credentialId.length),
      this.credentialId,
      this.coseKey(),
    ]);
    const attestationObject = cbor(
      new Map<unknown, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authenticatorData],
      ]),
    );
    return {
      ...this.identity(),
      response: {
        clientDataJSON: this.clientData('webauthn.create', challenge),
        attestationObject: base64url(attestationObject),
        transports: ['internal'],
      },
      authenticatorAttachment: 'platform',
    };
  }

  /** The browser's answer to sign-in options: a signature over the challenge. */
  signIn(options: CeremonyOptions) {
    const { rpId: givenRpId, challenge } = CeremonyOptionsSchema.parse(options);
    const rpId = givenRpId ?? new URL(this.origin).hostname;
    this.signCount += 1;
    const authenticatorData = Buffer.concat([
      rpIdHash(rpId),
      Buffer.from([USER_PRESENT | USER_VERIFIED]),
      uint32(this.signCount),
    ]);
    const clientDataJSON = this.clientData('webauthn.get', challenge);
    const signed = Buffer.concat([
      authenticatorData,
      createHash('sha256').update(Buffer.from(clientDataJSON, 'base64url')).digest(),
    ]);
    return {
      ...this.identity(),
      response: {
        clientDataJSON,
        authenticatorData: base64url(authenticatorData),
        signature: base64url(sign('sha256', signed, this.privateKey)),
      },
      authenticatorAttachment: 'platform' as const,
    };
  }

  private identity() {
    const id = base64url(this.credentialId);
    return { id, rawId: id, type: 'public-key' as const, clientExtensionResults: {} };
  }

  private clientData(type: string, challenge: string): string {
    const json = JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false });
    return base64url(Buffer.from(json));
  }

  private coseKey(): Buffer {
    const { x, y } = this.publicKey.export({ format: 'jwk' });
    if (x === undefined || y === undefined) throw new Error('Not an EC key');
    return cbor(
      new Map<unknown, unknown>([
        [COSE_KEY_TYPE, COSE_KEY_TYPE_EC2],
        [COSE_ALGORITHM, COSE_ALGORITHM_ES256],
        [COSE_CURVE, COSE_CURVE_P256],
        [COSE_X, Buffer.from(x, 'base64url')],
        [COSE_Y, Buffer.from(y, 'base64url')],
      ]),
    );
  }
}

function rpIdHash(rpId: string): Buffer {
  return createHash('sha256').update(rpId).digest();
}

function uint16(value: number): Buffer {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return bytes;
}

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}

function base64url(bytes: Buffer): string {
  return bytes.toString('base64url');
}

/** Just enough CBOR (RFC 8949) for attestation objects and COSE keys. */
function cbor(value: unknown): Buffer {
  if (typeof value === 'number') {
    return value >= 0 ? header(0, value) : header(1, -1 - value);
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([header(3, bytes.length), bytes]);
  }
  if (Buffer.isBuffer(value)) return Buffer.concat([header(2, value.length), value]);
  if (value instanceof Map) {
    const entries = [...value].flatMap(([key, item]) => [cbor(key), cbor(item)]);
    return Buffer.concat([header(5, value.size), ...entries]);
  }
  throw new Error('This CBOR encoder does not handle that value');
}

function header(majorType: number, length: number): Buffer {
  const type = majorType << 5;
  if (length < 24) return Buffer.from([type | length]);
  if (length < 0x100) return Buffer.from([type | 24, length]);
  return Buffer.concat([Buffer.from([type | 25]), uint16(length)]);
}
