import { randomBytes, randomUUID } from 'node:crypto';
import { CreateKeyCommand, KMSClient } from '@aws-sdk/client-kms';
import { describe, expect, it } from 'vitest';
import { AwsKmsKeyService } from '../../src/platform/encryption/aws-kms-key-service.js';
import type { KeyService } from '../../src/platform/encryption/key-service.js';
import { LocalKeyService } from '../../src/platform/encryption/local-key-service.js';
import { TEST_KMS_URL } from './support/test-environment.js';

const AES_256_KEY_BYTES = 32;

/** AWS KMS's own API, served by local-kms in docker-compose.yml and CI, with a new master key. */
async function awsKms(): Promise<KeyService> {
  const client = new KMSClient({
    endpoint: TEST_KMS_URL,
    region: 'eu-central-1',
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const { KeyMetadata } = await client.send(new CreateKeyCommand({}));
  if (KeyMetadata?.KeyId === undefined) throw new Error('local-kms made no key');
  return new AwsKmsKeyService(client, KeyMetadata.KeyId);
}

function localFake(): Promise<KeyService> {
  return Promise.resolve(new LocalKeyService(randomBytes(AES_256_KEY_BYTES)));
}

/**
 * The key service's contract (CODING_STANDARDS §3, Liskov substitution): the local fake that
 * development and tests use behaves as AWS KMS does in production (ADR 0013).
 */
describe.each([
  ['the local fake', localFake],
  ['AWS KMS', awsKms],
])('key service: %s', (_name, keyService) => {
  it('unwraps the Workspace key it made, for that workspace', async () => {
    const keys = await keyService();
    const workspaceId = randomUUID();

    const made = await keys.newWorkspaceKey(workspaceId);

    expect(made.key).toHaveLength(AES_256_KEY_BYTES);
    expect(made.wrapped.includes(made.key)).toBe(false);
    expect(await keys.unwrap(workspaceId, made.wrapped)).toEqual(made.key);
  });

  it('makes a different key for each workspace', async () => {
    const keys = await keyService();

    const [one, other] = await Promise.all([
      keys.newWorkspaceKey(randomUUID()),
      keys.newWorkspaceKey(randomUUID()),
    ]);

    expect(one.key.equals(other.key)).toBe(false);
  });

  it('refuses to unwrap a workspace’s key for another workspace', async () => {
    const keys = await keyService();
    const made = await keys.newWorkspaceKey(randomUUID());

    await expect(keys.unwrap(randomUUID(), made.wrapped)).rejects.toThrow();
  });

  it('refuses a wrapped key that was altered', async () => {
    const keys = await keyService();
    const workspaceId = randomUUID();
    const made = await keys.newWorkspaceKey(workspaceId);
    const altered = Buffer.from(made.wrapped);
    altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 0xff;

    await expect(keys.unwrap(workspaceId, altered)).rejects.toThrow();
  });
});
