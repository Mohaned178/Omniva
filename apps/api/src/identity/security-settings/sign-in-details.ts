import { Inject, Injectable } from '@nestjs/common';
import type { ChangeEmailRequest, ChangePasswordRequest } from '@omniva/schemas';
import { AUTH_ENGINE, type AuthEngine } from '../auth-engine.js';
import type { SessionCookies, SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { Reauthentication } from '../reauthentication.js';
import { SecurityLog } from '../security-log/security-log.js';
import { SessionLookupCache } from '../session-lookup-cache.js';

/**
 * The password and email address a user signs in with. Changing either needs
 * Re-authentication; a new address takes effect only once a link sent to it is followed
 * (Authentication.verifyEmail), and the old address is told.
 */
@Injectable()
export class SignInDetails {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly reauthentication: Reauthentication,
    private readonly securityLog: SecurityLog,
    private readonly sessions: SessionLookupCache,
  ) {}

  /** Sets a new password and signs every other Device out; this one stays signed in. */
  async changePassword(
    user: SignedInUser,
    { newPassword, ...proof }: ChangePasswordRequest,
    client: ClientContext,
  ): Promise<SessionCookies> {
    await this.reauthentication.confirm(user, proof, client);
    const result = await this.engine.api.changePassword({
      body: { currentPassword: proof.password, newPassword, revokeOtherSessions: true },
      headers: client.headers,
      returnHeaders: true,
    });
    await this.sessions.forgetSessionsOf(user.userId);
    await this.securityLog.record(user.userId, {
      kind: 'password-changed',
      device: client.device,
      notice: {},
    });
    return result.headers.getSetCookie();
  }

  /**
   * Sends a confirmation link to the new address. An address another account uses is
   * answered the same way and sent nothing, so nobody can find out who uses Omniva.
   */
  async changeEmail(
    user: SignedInUser,
    { newEmail, ...proof }: ChangeEmailRequest,
    client: ClientContext,
  ): Promise<void> {
    await this.reauthentication.confirm(user, proof, client);
    if (newEmail.toLowerCase() === user.email.toLowerCase()) return;
    await this.engine.api.changeEmail({ body: { newEmail }, headers: client.headers });
  }
}
