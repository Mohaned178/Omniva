import type { Provider } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { DatabaseClient } from '../platform/database/database-client.js';
import { PersonalWorkspaces } from '../workspaces/personal-workspaces.js';
import { SecurityEmails } from './security-email/security-emails.js';
import { AUTH_ENGINE, createAuthEngine } from './auth-engine.js';
import { SecurityLog } from './security-log/security-log.js';
import { SignInLimits } from './sign-in-limits.js';
import { SessionLookupCache } from './session-lookup-cache.js';
import { TwoFactorStatus } from './two-factor-status.js';
import { VerificationEmails } from './verification-email/verification-emails.js';

/** The one Better Auth instance, with Omniva's emails, workspaces and Security log. */
export const authEngineProvider: Provider = {
  provide: AUTH_ENGINE,
  inject: [
    AppConfig,
    DatabaseClient,
    PersonalWorkspaces,
    VerificationEmails,
    SecurityEmails,
    SecurityLog,
    SessionLookupCache,
    TwoFactorStatus,
    SignInLimits,
  ],
  useFactory: (
    config: AppConfig,
    database: DatabaseClient,
    personalWorkspaces: PersonalWorkspaces,
    verificationEmails: VerificationEmails,
    securityEmails: SecurityEmails,
    securityLog: SecurityLog,
    sessions: SessionLookupCache,
    twoFactor: TwoFactorStatus,
    limits: SignInLimits,
  ) =>
    createAuthEngine({
      config,
      database,
      sendVerificationEmail: (email, token) => verificationEmails.request(email, token),
      sendEmailChangeLink: (email, token) =>
        securityEmails.sendLink(email, { kind: 'email-change-link', token }),
      sendPasswordResetLink: (email, token) =>
        securityEmails.sendLink(email, { kind: 'password-reset-link', token }),
      provisionPersonalWorkspace: (userId) => personalWorkspaces.provisionFor(userId),
      onPasswordReset: async ({ id: userId, email }) => {
        // Without two-factor sign-in, whoever knew the old password is signed out with every
        // Device (spec A11). With it, the password alone never signed anyone in, and the
        // user's Devices stay signed in: they are where a Second-factor reset begun by someone
        // holding only the inbox is announced and cancelled (spec A12).
        const devicesSignedOut = !(await twoFactor.isOn(userId));
        if (devicesSignedOut) await database.session.deleteMany({ where: { userId } });
        await sessions.forgetSessionsOf(userId);
        // Whoever holds the inbox may now sign in at once, as the lockout's email promises.
        await limits.liftLockout(email);
        await securityLog.record(userId, {
          kind: 'password-reset',
          notice: { devicesSignedOut },
        });
      },
    }),
};
