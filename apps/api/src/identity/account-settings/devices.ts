import { Inject, Injectable } from '@nestjs/common';
import type { Device } from '@omniva/schemas';
import { AUTH_ENGINE, type AuthEngine } from '../auth-engine.js';
import type { SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { describeDevice } from '../device-description.js';
import { DeviceNotFound } from '../errors/device-not-found.js';
import { SecurityLog } from '../security-log/security-log.js';
import { SessionLookupCache } from '../session-lookup-cache.js';

/**
 * The Devices a user is signed in on (GLOSSARY.md, Device), each one session. The user sees
 * only their own, and can sign any of them out, or every other one at once.
 */
@Injectable()
export class Devices {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly securityLog: SecurityLog,
    private readonly sessions: SessionLookupCache,
  ) {}

  /** This Device first, then the others, most recently active first. */
  async list(user: SignedInUser, { headers }: ClientContext): Promise<Device[]> {
    const sessions = await this.engine.api.listSessions({ headers });
    return sessions
      .map((session) => ({
        id: session.id,
        description: describeDevice(session.userAgent),
        signedInAt: session.createdAt.toISOString(),
        lastActiveAt: session.updatedAt.toISOString(),
        isThisDevice: session.id === user.sessionId,
      }))
      .sort(
        (a, b) =>
          Number(b.isThisDevice) - Number(a.isThisDevice) ||
          b.lastActiveAt.localeCompare(a.lastActiveAt),
      );
  }

  async signOut(user: SignedInUser, deviceId: string, client: ClientContext): Promise<void> {
    const sessions = await this.engine.api.listSessions({ headers: client.headers });
    const target = sessions.find(({ id }) => id === deviceId);
    if (target === undefined) throw new DeviceNotFound('You are not signed in on that Device.');
    await this.engine.api.revokeSession({ body: { token: target.token }, headers: client.headers });
    await this.sessions.forgetSessionsOf(user.userId);
    await this.securityLog.record(user.userId, {
      kind: 'device-signed-out',
      device: describeDevice(target.userAgent),
    });
  }

  async signOutOthers(user: SignedInUser, client: ClientContext): Promise<void> {
    await this.engine.api.revokeOtherSessions({ headers: client.headers });
    await this.sessions.forgetSessionsOf(user.userId);
    await this.securityLog.record(user.userId, {
      kind: 'other-devices-signed-out',
      device: client.device,
    });
  }
}
