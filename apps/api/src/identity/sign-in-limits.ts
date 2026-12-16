import { Injectable } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { RateLimiter, type RateLimit } from '../platform/rate-limits/rate-limiter.js';
import type { ClientContext } from './client-context.js';
import { SignInLocked } from './errors/sign-in-locked.js';
import { SignUpLimitReached } from './errors/sign-up-limit-reached.js';
import { TooManyAttempts } from './errors/too-many-attempts.js';
import { SecurityLog } from './security-log/security-log.js';
import { UserEmailAddresses } from './user-email-addresses.js';

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;
const ONE_DAY = 24 * ONE_HOUR;

/** Sign-in attempts from one internet address, to any accounts: a guessing run is cut short. */
const SIGN_INS_PER_CLIENT: RateLimit = {
  name: 'sign-in-client',
  limit: 30,
  windowSeconds: FIFTEEN_MINUTES,
};
/**
 * Wrong passwords and Second factors for one address before its Sign-in lockout (GLOSSARY.md), which lasts the
 * rest of the window: guesses spread over many internet addresses still stop.
 */
const FAILED_SIGN_INS_PER_ADDRESS: RateLimit = {
  name: 'sign-in-wrong-password',
  limit: 5,
  windowSeconds: FIFTEEN_MINUTES,
};
const SIGN_UPS_PER_CLIENT: RateLimit = {
  name: 'sign-up-client',
  limit: 10,
  windowSeconds: ONE_HOUR,
};
/**
 * Accounts one internet address may make in a day (ADR 0023). The hourly limit above is looser
 * than this, so it only matters where an operator scales the daily one up.
 */
const SIGN_UPS_PER_CLIENT_PER_DAY: RateLimit = {
  name: 'sign-up-client-day',
  limit: 3,
  windowSeconds: ONE_DAY,
};
/** Everyone shares this one subject, so the limit counts every sign-up on the site. */
const SITE_SIGN_UPS_SUBJECT = 'everyone';
/** The site's daily cap on new accounts; how many is a setting (`SITE_SIGN_UPS_PER_DAY`). */
function siteSignUpsPerDay(limit: number): RateLimit {
  return { name: 'sign-up-site-day', limit, windowSeconds: ONE_DAY };
}
const RESET_REQUESTS_PER_CLIENT: RateLimit = {
  name: 'password-reset-client',
  limit: 10,
  windowSeconds: ONE_HOUR,
};
/** Reset links one inbox receives: more would only flood it. */
const RESET_LINKS_PER_ADDRESS: RateLimit = {
  name: 'password-reset-address',
  limit: 3,
  windowSeconds: ONE_HOUR,
};
const VERIFICATION_RESENDS_PER_CLIENT: RateLimit = {
  name: 'verification-resend-client',
  limit: 10,
  windowSeconds: ONE_HOUR,
};
/** Verification links one inbox receives on request: more would only flood it. */
const VERIFICATION_LINKS_PER_ADDRESS: RateLimit = {
  name: 'verification-resend-address',
  limit: 3,
  windowSeconds: ONE_HOUR,
};
/** Re-authentications one user may try: a stolen session cannot guess the password through it. */
const REAUTHENTICATIONS_PER_USER: RateLimit = {
  name: 'reauthentication-user',
  limit: 10,
  windowSeconds: FIFTEEN_MINUTES,
};

/**
 * Omniva's limits on signing in, signing up, password resets and Re-authentication (spec, D3),
 * counted in Redis and in PostgreSQL while Redis is away. Addresses are compared as mailboxes
 * compare them, ignoring case.
 */
@Injectable()
export class SignInLimits {
  constructor(
    private readonly limiter: RateLimiter,
    private readonly addresses: UserEmailAddresses,
    private readonly securityLog: SecurityLog,
    private readonly config: AppConfig,
  ) {}

  async admitSignIn(client: ClientContext): Promise<void> {
    await this.admitClient(SIGN_INS_PER_CLIENT, client);
  }

  /**
   * An hourly limit and a daily one per internet address, then the site's daily cap, which
   * protects the day's email quota from a flood of sign-ups (ADR 0023). The cap is checked last:
   * counting is what spends it, so a sign-up refused earlier must never reach it.
   */
  async admitSignUp(client: ClientContext): Promise<void> {
    await this.admitClient(SIGN_UPS_PER_CLIENT, client);
    await this.admitSignUpWithin(this.scaled(SIGN_UPS_PER_CLIENT_PER_DAY), client.clientAddress);
    await this.admitSignUpWithin(
      siteSignUpsPerDay(this.config.siteSignUpsPerDay),
      SITE_SIGN_UPS_SUBJECT,
    );
  }

  /** A request for a password reset or a Second-factor reset, from one internet address. */
  async admitResetRequest(client: ClientContext): Promise<void> {
    await this.admitClient(RESET_REQUESTS_PER_CLIENT, client);
  }

  /** A request for the verification link again, from one internet address. */
  async admitVerificationResend(client: ClientContext): Promise<void> {
    await this.admitClient(VERIFICATION_RESENDS_PER_CLIENT, client);
  }

  async admitReauthentication(userId: string): Promise<void> {
    await this.admit(REAUTHENTICATIONS_PER_USER, userId);
  }

  /** Whether another reset link may go to the address now; the request is answered either way. */
  async mayEmailResetLink(email: string): Promise<boolean> {
    return this.limiter.allows(RESET_LINKS_PER_ADDRESS, mailbox(email));
  }

  /** Whether another verification link may go to the address now; the request is answered either way. */
  async mayEmailVerificationLink(email: string): Promise<boolean> {
    return this.limiter.allows(VERIFICATION_LINKS_PER_ADDRESS, mailbox(email));
  }

  /** Refuses any sign-in to an address while its Sign-in lockout lasts. */
  async refuseWhileLocked(email: string): Promise<void> {
    if (await this.limiter.hasReached(FAILED_SIGN_INS_PER_ADDRESS, mailbox(email))) {
      throw new SignInLocked('Sign-in is paused for a while after too many failed attempts.');
    }
  }

  /** Ends the address's Sign-in lockout and forgets its wrong guesses (a password reset does). */
  async liftLockout(email: string): Promise<void> {
    await this.limiter.forget(FAILED_SIGN_INS_PER_ADDRESS, mailbox(email));
  }

  /**
   * Counts a wrong password, or a wrong Second factor after the right password, for the
   * address. The one that starts a Sign-in lockout is announced to the address's user, if it
   * has one, once per lockout.
   */
  async countFailedSignIn(email: string, client: ClientContext): Promise<void> {
    const wrong = await this.limiter.count(FAILED_SIGN_INS_PER_ADDRESS, mailbox(email));
    if (wrong !== FAILED_SIGN_INS_PER_ADDRESS.limit) return;
    const owner = await this.addresses.ownerOf(email);
    if (owner === undefined) return;
    await this.securityLog.record(owner.userId, {
      kind: 'sign-in-locked',
      device: client.device,
      notice: {},
    });
  }

  /** Limits per internet address scale where many people share one (AppConfig). */
  private async admitClient(rule: RateLimit, { clientAddress }: ClientContext): Promise<void> {
    await this.admit(this.scaled(rule), clientAddress);
  }

  private scaled(rule: RateLimit): RateLimit {
    return { ...rule, limit: rule.limit * this.config.clientRateLimitScale };
  }

  private async admitSignUpWithin(rule: RateLimit, subject: string): Promise<void> {
    if (!(await this.limiter.allows(rule, subject))) {
      throw new SignUpLimitReached('No more accounts can be made today. Try again tomorrow.');
    }
  }

  private async admit(rule: RateLimit, subject: string): Promise<void> {
    if (!(await this.limiter.allows(rule, subject))) {
      throw new TooManyAttempts('Too many attempts. Wait a while, then try again.');
    }
  }
}

function mailbox(email: string): string {
  return email.trim().toLowerCase();
}
