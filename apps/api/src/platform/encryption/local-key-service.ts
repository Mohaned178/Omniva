import { randomBytes } from 'node:crypto';
import { KeyService, type NewWorkspaceKey } from './key-service.js';
import { openBytes, sealBytes } from './sealed-bytes.js';

const WORKSPACE_KEY_BYTES = 32;

/**
 * The key service of development and tests (ADR 0013): the master key comes from the
 * environment rather than from a managed key service. Deployed environments use AWS KMS.
 */
export class LocalKeyService extends KeyService {
  constructor(private readonly masterKey: Buffer) {
    super();
  }

  newWorkspaceKey(workspaceId: string): Promise<NewWorkspaceKey> {
    const key = randomBytes(WORKSPACE_KEY_BYTES);
    return Promise.resolve({
      key,
      wrapped: sealBytes(this.masterKey, key, workspaceKeyContext(workspaceId)),
    });
  }

  unwrap(workspaceId: string, wrapped: Uint8Array): Promise<Buffer> {
    return Promise.resolve().then(() =>
      openBytes(this.masterKey, wrapped, workspaceKeyContext(workspaceId)),
    );
  }
}

/** What a wrapped key is bound to, so it opens for its own workspace only. */
export function workspaceKeyContext(workspaceId: string): string {
  return `workspace ${workspaceId} key`;
}
