import { Inject, Injectable } from '@nestjs/common';
import type { PasswordReset, PasswordResetRequest } from '@omniva/schemas';
import { isAPIError } from 'better-auth/api';
import { AUTH_ENGINE, type AuthEngine } from './auth-engine.js';
import type { ClientContext } from './client-context.js';
import { InvalidResetLink } from './errors/invalid-reset-link.js';
import { SignInLimits } from './sign-in-limits.js';

/**
 * Password reset by emailed link (spec A11). Asking looks the same whether or not the address
 * has an account, so nobody can find out who uses Omniva. A reset signs every Device out; the
 * user is told and the Security log records it (createAuthEngine's onPasswordReset).
 */
@Injectable()
export class PasswordRecovery {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly limits: SignInLimits,
  ) {}

  /** Emails a reset link, unless the address has had its share of them lately. */
  async requestReset({ email }: PasswordResetRequest, client: ClientContext): Promise<void> {
    await this.limits.admitPasswordResetRequest(client);
    if (!(await this.limits.mayEmailResetLink(email))) return;
    await this.engine.api.requestPasswordReset({ body: { email }, headers: client.headers });
  }

  async reset({ token, password }: PasswordReset): Promise<void> {
    await this.engine.api
      .resetPassword({ body: { token, newPassword: password } })
      .catch((error: unknown) => {
        if (isAPIError(error)) throw new InvalidResetLink('The link is not valid any more.');
        throw error;
      });
  }
}
