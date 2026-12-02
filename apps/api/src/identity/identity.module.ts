import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TrustedOriginGuard } from '../platform/http/trusted-origin.guard.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { AccountEmails } from './account-email/account-emails.js';
import { AccountRecoveryController } from './account-recovery.controller.js';
import { AccountSecurityController } from './account-settings/account-security.controller.js';
import { AccountSecurityView } from './account-settings/account-security-view.js';
import { Devices } from './account-settings/devices.js';
import { DevicesController } from './account-settings/devices.controller.js';
import { PasskeySettings } from './account-settings/passkey-settings.js';
import { PasskeysController } from './account-settings/passkeys.controller.js';
import { SignInDetails } from './account-settings/sign-in-details.js';
import { TwoFactorController } from './account-settings/two-factor.controller.js';
import { TwoFactorSettings } from './account-settings/two-factor-settings.js';
import { AuthController } from './auth.controller.js';
import { authEngineProvider } from './auth-engine.provider.js';
import { Authentication } from './authentication.js';
import { CurrentSessionView } from './current-session-view.js';
import { KnownDevices } from './known-devices.js';
import { PasswordRecovery } from './password-recovery.js';
import { PendingSignIns } from './pending-sign-ins.js';
import { Reauthentication } from './reauthentication.js';
import { TwoFactorStatus } from './two-factor-status.js';
import { SecondFactorResets } from './second-factor-reset/second-factor-resets.js';
import { SecurityLog } from './security-log/security-log.js';
import { SessionController } from './session.controller.js';
import { SessionGuard } from './session.guard.js';
import { SessionLookupCache } from './session-lookup-cache.js';
import { SignInLimits } from './sign-in-limits.js';
import { SignInRecords } from './sign-in-records.js';
import { UserEmailAddresses } from './user-email-addresses.js';
import { VerificationEmails } from './verification-email/verification-emails.js';
import { WorkspaceAccessGuard } from './workspace-access.guard.js';

/**
 * Identity & Access, API side (ADR 0006). Its guards apply to every endpoint, in this order:
 * a request that changes anything must come from the web app, then it must carry a valid
 * session unless the endpoint is public, then a request that names a workspace must come from
 * a member of it whose role allows the endpoint. Other modules' sensitive actions ask for
 * Re-authentication through the exported service.
 */
@Module({
  imports: [WorkspacesModule],
  controllers: [
    AuthController,
    AccountRecoveryController,
    SessionController,
    AccountSecurityController,
    TwoFactorController,
    PasskeysController,
    DevicesController,
  ],
  providers: [
    authEngineProvider,
    Authentication,
    CurrentSessionView,
    VerificationEmails,
    AccountEmails,
    UserEmailAddresses,
    SecurityLog,
    SessionLookupCache,
    KnownDevices,
    PendingSignIns,
    SignInRecords,
    SignInLimits,
    Reauthentication,
    TwoFactorStatus,
    PasswordRecovery,
    SecondFactorResets,
    TwoFactorSettings,
    PasskeySettings,
    Devices,
    SignInDetails,
    AccountSecurityView,
    { provide: APP_GUARD, useClass: TrustedOriginGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: WorkspaceAccessGuard },
  ],
  // The full export and account deletion confirm with Reauthentication, and the export is
  // recorded in the Security log and announced (spec A15, A17).
  exports: [UserEmailAddresses, Reauthentication, SecurityLog],
})
export class IdentityModule {}
