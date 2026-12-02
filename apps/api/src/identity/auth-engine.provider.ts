import type { Provider } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { DatabaseClient } from '../platform/database/database-client.js';
import { PersonalWorkspaces } from '../workspaces/personal-workspaces.js';
import { AccountEmails } from './account-email/account-emails.js';
import { AUTH_ENGINE, createAuthEngine } from './auth-engine.js';
import { SecurityLog } from './security-log/security-log.js';
import { SessionLookupCache } from './session-lookup-cache.js';
import { VerificationEmails } from './verification-email/verification-emails.js';

/** The one Better Auth instance, with Omniva's emails, workspaces and Security log. */
export const authEngineProvider: Provider = {
  provide: AUTH_ENGINE,
  inject: [
    AppConfig,
    DatabaseClient,
    PersonalWorkspaces,
    VerificationEmails,
    AccountEmails,
    SecurityLog,
    SessionLookupCache,
  ],
  useFactory: (
    config: AppConfig,
    database: DatabaseClient,
    personalWorkspaces: PersonalWorkspaces,
    verificationEmails: VerificationEmails,
    accountEmails: AccountEmails,
    securityLog: SecurityLog,
    sessions: SessionLookupCache,
  ) =>
    createAuthEngine({
      config,
      database,
      sendVerificationEmail: (email, token) => verificationEmails.request(email, token),
      sendEmailChangeLink: (email, token) =>
        accountEmails.sendLink(email, { kind: 'email-change-link', token }),
      sendPasswordResetLink: (email, token) =>
        accountEmails.sendLink(email, { kind: 'password-reset-link', token }),
      provisionPersonalWorkspace: (userId) => personalWorkspaces.provisionFor(userId),
      onPasswordReset: async (userId) => {
        await sessions.forgetSessionsOf(userId);
        await securityLog.record(userId, { kind: 'password-reset', notice: {} });
      },
    }),
};
