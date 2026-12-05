import { Injectable } from '@nestjs/common';
import type { Reauthentication as ReauthenticationProof } from '@omniva/schemas';
import { WorkspaceKeys } from '../platform/encryption/workspace-keys.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { PersonalWorkspaces } from '../workspaces/personal-workspaces.js';
import { WorkspaceDeletion } from '../workspaces/workspace-deletion.js';
import { Authentication, type SessionCookies, type SignedInUser } from './authentication.js';
import type { ClientContext } from './client-context.js';
import { Reauthentication } from './reauthentication.js';
import { SessionLookupCache } from './session-lookup-cache.js';

/**
 * User deletion (GLOSSARY.md; spec A18, M142): after Re-authentication, the user leaves with
 * everything of theirs. Their workspace's key is shredded first, so its files and Sensitive
 * fields can be read nowhere from then on, even if what follows fails and the user asks again.
 * Then, in one transaction, their personal workspace goes with all it holds, its stored bytes are
 * queued for removal, and the user goes with their sign-in, Devices and Security log. Only then
 * is every Device signed out, so a user whose deletion failed is still signed in to ask again.
 */
@Injectable()
export class UserDeletion {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly reauthentication: Reauthentication,
    private readonly authentication: Authentication,
    private readonly sessions: SessionLookupCache,
    private readonly personalWorkspaces: PersonalWorkspaces,
    private readonly workspaceDeletion: WorkspaceDeletion,
    private readonly keys: WorkspaceKeys,
  ) {}

  /** The cookies that sign this browser out. */
  async delete(
    user: SignedInUser,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<SessionCookies> {
    await this.reauthentication.confirm(user, proof, client);
    const workspace = await this.personalWorkspaces.membershipOf(user.userId);
    if (workspace === undefined) {
      await this.deleteUserRows(user.userId);
    } else {
      await this.keys.shred(workspace.workspaceId);
      await this.deleteUserRows(user.userId, workspace.workspaceId);
    }
    const cookies = await this.authentication.signOut(client.headers);
    await this.sessions.forgetSessionsOf(user.userId);
    return cookies;
  }

  /** The user's rows, and their workspace's when they have one, in one transaction. */
  private async deleteUserRows(userId: string, workspaceId?: string): Promise<void> {
    const scope = workspaceId === undefined ? { userId } : { userId, workspaceId };
    await this.database.$scopedTransaction(scope, async (transaction) => {
      if (workspaceId !== undefined)
        await this.workspaceDeletion.deleteIn(transaction, workspaceId);
      // Better Auth's short-lived tokens, such as a password-reset link, keep the user's id in
      // their value, the only place they name it.
      await transaction.verification.deleteMany({ where: { value: { contains: userId } } });
      await transaction.user.deleteMany({ where: { id: userId } });
    });
  }
}
