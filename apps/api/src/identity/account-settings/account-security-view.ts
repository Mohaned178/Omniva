import { Injectable } from '@nestjs/common';
import type { AccountSecurity } from '@omniva/schemas';
import { SecondFactorResets } from '../second-factor-reset/second-factor-resets.js';
import { TwoFactorStatus } from '../two-factor-status.js';
import { PasskeySettings } from './passkey-settings.js';
import { TwoFactorSettings } from './two-factor-settings.js';

/** How the user's sign-in is protected, for the Security section of their settings. */
@Injectable()
export class AccountSecurityView {
  constructor(
    private readonly twoFactor: TwoFactorSettings,
    private readonly passkeys: PasskeySettings,
    private readonly resets: SecondFactorResets,
    private readonly status: TwoFactorStatus,
  ) {}

  async forUser(userId: string): Promise<AccountSecurity> {
    // First: a reset whose wait is over completes as it is read, turning two-factor off.
    const secondFactorReset = await this.resets.pendingFor(userId);
    const [isOn, recoveryCodesLeft, passkeys] = await Promise.all([
      this.status.isOn(userId),
      this.twoFactor.recoveryCodesLeft(userId),
      this.passkeys.passkeysOf(userId),
    ]);
    return { twoFactor: { isOn, recoveryCodesLeft }, passkeys, secondFactorReset };
  }
}
