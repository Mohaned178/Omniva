/** A Workspace key just made: in the clear for use now, and wrapped by the master key for keeping. */
export interface NewWorkspaceKey {
  readonly key: Buffer;
  readonly wrapped: Buffer;
}

/**
 * The master key's holder (ADR 0013): it makes Workspace keys and unwraps kept ones, and never
 * gives out the master key itself. AWS KMS in production, a local fake in development and
 * tests. A wrapped key is bound to its workspace, so it unwraps for no other. Also the DI token.
 */
export abstract class KeyService {
  abstract newWorkspaceKey(workspaceId: string): Promise<NewWorkspaceKey>;

  /** The key in the clear; rejects a wrapped key made for another workspace or altered. */
  abstract unwrap(workspaceId: string, wrapped: Uint8Array): Promise<Buffer>;
}
