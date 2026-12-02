import { DecryptCommand, GenerateDataKeyCommand, type KMSClient } from '@aws-sdk/client-kms';
import { KeyService, type NewWorkspaceKey } from './key-service.js';

/**
 * AWS KMS, Frankfurt, holding the one master key (ADR 0013, ADR 0017). Each Workspace key is a
 * KMS data key; the workspace is its encryption context, so KMS unwraps it for that workspace
 * only, and every unwrap is in KMS's own log.
 */
export class AwsKmsKeyService extends KeyService {
  constructor(
    private readonly client: KMSClient,
    private readonly masterKeyId: string,
  ) {
    super();
  }

  async newWorkspaceKey(workspaceId: string): Promise<NewWorkspaceKey> {
    const { Plaintext, CiphertextBlob } = await this.client.send(
      new GenerateDataKeyCommand({
        KeyId: this.masterKeyId,
        KeySpec: 'AES_256',
        EncryptionContext: contextOf(workspaceId),
      }),
    );
    if (Plaintext === undefined || CiphertextBlob === undefined) {
      throw new Error('KMS returned no data key.');
    }
    return { key: Buffer.from(Plaintext), wrapped: Buffer.from(CiphertextBlob) };
  }

  async unwrap(workspaceId: string, wrapped: Uint8Array): Promise<Buffer> {
    const { Plaintext } = await this.client.send(
      new DecryptCommand({
        KeyId: this.masterKeyId,
        CiphertextBlob: wrapped,
        EncryptionContext: contextOf(workspaceId),
      }),
    );
    if (Plaintext === undefined) throw new Error('KMS returned no key.');
    return Buffer.from(Plaintext);
  }
}

function contextOf(workspaceId: string): Record<string, string> {
  return { workspaceId };
}
