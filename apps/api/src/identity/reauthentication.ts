import { Inject, Injectable } from '@nestjs/common';
import type { Reauthentication as Proof, SecondFactorProof } from '@omniva/schemas';
import { isAPIError } from 'better-auth/api';
import { AUTH_ENGINE, type AuthEngine } from './auth-engine.js';
import type { SignedInUser } from './authentication.js';
import type { ClientContext } from './client-context.js';
import { ReauthenticationFailed } from './errors/reauthentication-failed.js';
import { SignInLimits } from './sign-in-limits.js';
import { TwoFactorStatus } from './two-factor-status.js';

/**
 * Re-authentication (GLOSSARY.md; spec A14): before a sensitive change, the signed-in user
 * gives their password again, and their Second factor as well when two-factor sign-in is on,
 * so a session left open on a shared computer cannot make it. Exported for the other modules'
 * sensitive actions, such as a full export, as well as for User deletion.
 */
@Injectable()
export class Reauthentication {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly twoFactor: TwoFactorStatus,
    private readonly limits: SignInLimits,
  ) {}

  /** Resolves when the proof is right; rejects with ReauthenticationFailed otherwise. */
  async confirm(user: SignedInUser, proof: Proof, client: ClientContext): Promise<void> {
    await this.limits.admitReauthentication(user.userId);
    const isPasswordRight = await this.isRight(() =>
      this.engine.api.verifyPassword({
        body: { password: proof.password },
        headers: client.headers,
      }),
    );
    if (!isPasswordRight) throw failed();
    if (!(await this.twoFactor.isOn(user.userId))) return;
    if (proof.secondFactor === undefined) throw failed();
    if (!(await this.isSecondFactorRight(proof.secondFactor, client))) throw failed();
  }

  private async isSecondFactorRight(
    { method, code }: SecondFactorProof,
    { headers }: ClientContext,
  ): Promise<boolean> {
    return this.isRight(() =>
      method === 'authenticator'
        ? this.engine.api.verifyTOTP({ body: { code }, headers })
        : this.engine.api.verifyBackupCode({ body: { code, disableSession: true }, headers }),
    );
  }

  /** Better Auth answers a wrong password or code with an error; anything else is a fault. */
  private async isRight(check: () => Promise<unknown>): Promise<boolean> {
    try {
      await check();
      return true;
    } catch (error) {
      if (isAPIError(error)) return false;
      throw error;
    }
  }
}

function failed(): ReauthenticationFailed {
  return new ReauthenticationFailed('Enter your password, and your code if asked, to continue.');
}
