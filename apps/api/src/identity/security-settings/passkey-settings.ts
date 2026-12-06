import { Inject, Injectable } from '@nestjs/common';
import type {
  AddPasskeyRequest,
  Passkey,
  Reauthentication as ReauthenticationProof,
} from '@omniva/schemas';
import { isAPIError } from 'better-auth/api';
import { DatabaseClient } from '../../platform/database/database-client.js';
import { AUTH_ENGINE, type AuthEngine } from '../auth-engine.js';
import type { PasskeyCeremony, SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { InvalidPasskey } from '../errors/invalid-passkey.js';
import { PasskeyNotFound } from '../errors/passkey-not-found.js';
import { Reauthentication } from '../reauthentication.js';
import { SecurityLog } from '../security-log/security-log.js';

/** Better Auth leaves the time a passkey was added unset only for rows it did not write. */
const UNKNOWN_TIME = new Date(0);

/**
 * The user's Passkeys (GLOSSARY.md). Adding one needs Re-authentication, since a passkey signs
 * in on its own; removing one does too. Both are announced and logged.
 */
@Injectable()
export class PasskeySettings {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly database: DatabaseClient,
    private readonly reauthentication: Reauthentication,
    private readonly securityLog: SecurityLog,
  ) {}

  /** Options for the browser to create a new passkey with, for this user and this site. */
  async registrationOptions(
    user: SignedInUser,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<PasskeyCeremony> {
    await this.reauthentication.confirm(user, proof, client);
    const result = await this.engine.api.generatePasskeyRegistrationOptions({
      // The password manager lists the passkey under the user's address.
      query: { name: user.email },
      headers: client.headers,
      returnHeaders: true,
    });
    return { options: { ...result.response }, cookies: result.headers.getSetCookie() };
  }

  /** Keeps the new passkey once its answer to the options is verified for this site. */
  async add(
    user: SignedInUser,
    { response, name }: AddPasskeyRequest,
    client: ClientContext,
  ): Promise<Passkey> {
    const added = await this.engine.api
      .verifyPasskeyRegistration({
        body: { response, ...(name !== undefined && { name }) },
        headers: client.headers,
      })
      .catch((error: unknown) => {
        if (isAPIError(error)) throw new InvalidPasskey('The passkey could not be added here.');
        throw error;
      });
    await this.securityLog.record(user.userId, {
      kind: 'passkey-added',
      device: client.device,
      notice: {},
    });
    return toPasskey(added);
  }

  async remove(
    user: SignedInUser,
    passkeyId: string,
    proof: ReauthenticationProof,
    client: ClientContext,
  ): Promise<void> {
    await this.reauthentication.confirm(user, proof, client);
    await this.engine.api
      .deletePasskey({ body: { id: passkeyId }, headers: client.headers })
      .catch((error: unknown) => {
        if (isAPIError(error)) throw new PasskeyNotFound('You have no such passkey.');
        throw error;
      });
    await this.securityLog.record(user.userId, {
      kind: 'passkey-removed',
      device: client.device,
      notice: {},
    });
  }

  /** The user's passkeys, oldest first. */
  async passkeysOf(userId: string): Promise<Passkey[]> {
    const passkeys = await this.database.passkey.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, createdAt: true },
    });
    return passkeys.map(toPasskey);
  }
}

function toPasskey({
  id,
  name,
  createdAt,
}: {
  id: string;
  name?: string | null | undefined;
  createdAt?: Date | null | undefined;
}): Passkey {
  return { id, name: name ?? null, addedAt: (createdAt ?? UNKNOWN_TIME).toISOString() };
}
