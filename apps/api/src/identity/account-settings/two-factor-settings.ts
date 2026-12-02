import { Inject, Injectable } from '@nestjs/common';
import type {
  Reauthentication as ReauthenticationProof,
  RecoveryCodes,
  TwoFactorSetup,
} from '@omniva/schemas';
import { isAPIError } from 'better-auth/api';
import { DatabaseClient } from '../../platform/database/database-client.js';
import { AUTH_ENGINE, type AuthEngine } from '../auth-engine.js';
import type { SessionCookies, SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { InvalidCode } from '../errors/invalid-code.js';
import { TwoFactorAlreadyOn } from '../errors/two-factor-already-on.js';
import { TwoFactorNotOn } from '../errors/two-factor-not-on.js';
import { Reauthentication } from '../reauthentication.js';
import { SecurityLog } from '../security-log/security-log.js';
import { SessionLookupCache } from '../session-lookup-cache.js';

/**
 * Two-factor sign-in with an authenticator app and Recovery codes (spec A10). It is turned on
 * only once the app shows a code that matches, so nobody locks themselves out with a mistyped
 * key. Every change needs Re-authentication, and is announced and logged.
 */
@Injectable()
export class TwoFactorSettings {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly database: DatabaseClient,
    private readonly reauthentication: Reauthentication,
    private readonly securityLog: SecurityLog,
    private readonly sessions: SessionLookupCache,
  ) {}

  /** A new key for the app and new Recovery codes; nothing changes until the app confirms. */
  async setUp(
    user: SignedInUser,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<TwoFactorSetup> {
    await this.reauthentication.confirm(user, proof, client);
    if (await this.isOn(user.userId)) throw alreadyOn();
    const setup = await this.engine.api.enableTwoFactor({
      body: { password: proof.password },
      headers: client.headers,
    });
    if (!('totpURI' in setup)) throw new Error('Better Auth set up no authenticator app');
    const secret = new URL(setup.totpURI).searchParams.get('secret') ?? '';
    return { setupUri: setup.totpURI, secret, recoveryCodes: setup.backupCodes };
  }

  /** Turns two-factor sign-in on once the app's code matches the key just set up. */
  async confirm(user: SignedInUser, code: string, client: ClientContext): Promise<SessionCookies> {
    if (await this.isOn(user.userId)) throw alreadyOn();
    const result = await this.engine.api
      .verifyTOTP({ body: { code }, headers: client.headers, returnHeaders: true })
      .catch((error: unknown) => {
        if (!isAPIError(error)) throw error;
        if (error.body?.code === 'INVALID_CODE') {
          throw new InvalidCode('The code does not match the app. Try the newest one.');
        }
        throw notOn();
      });
    // Better Auth replaced this Device's session with a new one.
    await this.sessions.forgetSessionsOf(user.userId);
    await this.securityLog.record(user.userId, {
      kind: 'two-factor-turned-on',
      device: client.device,
      notice: {},
    });
    return result.headers.getSetCookie();
  }

  /** New Recovery codes in place of the old ones, which stop working. */
  async renewRecoveryCodes(
    user: SignedInUser,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<RecoveryCodes> {
    await this.reauthentication.confirm(user, proof, client);
    if (!(await this.isOn(user.userId))) throw notOn();
    const { backupCodes } = await this.engine.api.generateBackupCodes({
      body: { password: proof.password },
      headers: client.headers,
    });
    await this.securityLog.record(user.userId, {
      kind: 'recovery-codes-renewed',
      device: client.device,
      notice: {},
    });
    return { recoveryCodes: backupCodes };
  }

  async turnOff(
    user: SignedInUser,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<SessionCookies> {
    await this.reauthentication.confirm(user, proof, client);
    if (!(await this.isOn(user.userId))) throw notOn();
    const result = await this.engine.api.disableTwoFactor({
      body: { password: proof.password },
      headers: client.headers,
      returnHeaders: true,
    });
    await this.sessions.forgetSessionsOf(user.userId);
    await this.securityLog.record(user.userId, {
      kind: 'two-factor-turned-off',
      device: client.device,
      notice: {},
    });
    return result.headers.getSetCookie();
  }

  /** How many Recovery codes the user has left; none while two-factor sign-in is off. */
  async recoveryCodesLeft(userId: string): Promise<number> {
    if (!(await this.isOn(userId))) return 0;
    const { backupCodes } = await this.engine.api.viewBackupCodes({ body: { userId } });
    return backupCodes.length;
  }

  async isOn(userId: string): Promise<boolean> {
    const user = await this.database.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true },
    });
    return user?.twoFactorEnabled === true;
  }
}

function alreadyOn(): TwoFactorAlreadyOn {
  return new TwoFactorAlreadyOn('Two-factor sign-in is on already. Turn it off to change apps.');
}

function notOn(): TwoFactorNotOn {
  return new TwoFactorNotOn('Two-factor sign-in is not on. Set up an authenticator app first.');
}
