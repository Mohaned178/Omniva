import { Injectable } from '@nestjs/common';
import type { AccountSecurity } from '@omniva/schemas';
import { SecondFactorResets } from '../second-factor-reset/second-factor-resets.js';
import { PasskeySettings } from './passkey-settings.js';
import { TwoFactorSettings } from './two-factor-settings.js';

/** How the user's sign-in is protected, for the Security section of their settings. */
@Injectable()
export class AccountSecurityView {
  constructor(
    private readonly twoFactor: TwoFactorSettings,
    private readonly passkeys: PasskeySettings,
    private readonly resets: SecondFactorResets,
  ) {}

  async forUser(userId: string): Promise<AccountSecurity> {
    const [isOn, recoveryCodesLeft, passkeys, secondFactorReset] = await Promise.all([
      this.twoFactor.isOn(userId),
      this.twoFactor.recoveryCodesLeft(userId),
      this.passkeys.passkeysOf(userId),
      this.resets.pendingFor(userId),
    ]);
    return { twoFactor: { isOn, recoveryCodesLeft }, passkeys, secondFactorReset };
  }
}
