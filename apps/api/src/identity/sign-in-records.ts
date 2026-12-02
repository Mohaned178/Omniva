import { Injectable } from '@nestjs/common';
import type { ClientContext } from './client-context.js';
import { KnownDevices } from './known-devices.js';
import { SecurityLog } from './security-log/security-log.js';

/**
 * What happens when anyone finishes signing in: the Security log records it with its Device,
 * and the user is emailed when the Device is new to their account (spec A15).
 */
@Injectable()
export class SignInRecords {
  constructor(
    private readonly securityLog: SecurityLog,
    private readonly knownDevices: KnownDevices,
  ) {}

  /** Records the sign-in, and returns the cookie that makes the browser known from now on. */
  async record(
    userId: string,
    client: ClientContext,
    { announce = true }: { announce?: boolean } = {},
  ): Promise<string> {
    const isNewDevice = !this.knownDevices.isKnown(client.headers, userId);
    await this.securityLog.record(userId, {
      kind: 'signed-in',
      device: client.device,
      ...(announce && isNewDevice && { notice: {} }),
    });
    return this.knownDevices.rememberCookie(userId);
  }
}
