import { Inject, Injectable } from '@nestjs/common';
import type {
  EmailVerificationResend,
  PasskeyAssertion,
  SecondFactorProof,
  SignInRequest,
  SignUpRequest,
  WebAuthnData,
} from '@omniva/schemas';
import { isAPIError } from 'better-auth/api';
import { AUTH_ENGINE, type AuthEngine } from './auth-engine.js';
import type { ClientContext } from './client-context.js';
import { emailVerificationClaims } from './email-verification-claims.js';
import { EmailAlreadyVerified } from './errors/email-already-verified.js';
import { EmailNotVerified } from './errors/email-not-verified.js';
import { InvalidCredentials } from './errors/invalid-credentials.js';
import { InvalidSecondFactor } from './errors/invalid-second-factor.js';
import { InvalidVerificationToken } from './errors/invalid-verification-token.js';
import { PasskeyNotRecognised } from './errors/passkey-not-recognised.js';
import { SignInNotStarted } from './errors/sign-in-not-started.js';
import { setsSession } from './omniva-cookies.js';
import { PendingSignIns } from './pending-sign-ins.js';
import { SecondFactorResets } from './second-factor-reset/second-factor-resets.js';
import { SecurityLog } from './security-log/security-log.js';
import { SessionLookupCache } from './session-lookup-cache.js';
import { SignInLimits } from './sign-in-limits.js';
import { SignInRecords } from './sign-in-records.js';
import { UserEmailAddresses } from './user-email-addresses.js';

/** Set-Cookie headers to pass on to the browser unchanged. */
export type SessionCookies = readonly string[];

export interface SignedInUser {
  readonly userId: string;
  readonly email: string;
  /** The session, which is the Device they are signed in on (GLOSSARY.md, Device). */
  readonly sessionId: string;
}

export interface SessionLookup {
  readonly user: SignedInUser | undefined;
  /** A lookup can renew the session, which refreshes its cookie. */
  readonly cookies: SessionCookies;
}

/** How a sign-in with the password went: done, or waiting for the Second factor. */
export interface SignInOutcome {
  readonly isSecondFactorRequired: boolean;
  readonly cookies: SessionCookies;
}

/** Options the browser hands to WebAuthn, with the cookie that remembers their challenge. */
export interface PasskeyCeremony {
  readonly options: WebAuthnData;
  readonly cookies: SessionCookies;
}

/** Better Auth requires a name at sign-up; Omniva asks for none. */
const NO_NAME = '';
/** The Second-factor step answers these when the password step is missing or used up. */
const SIGN_IN_NOT_STARTED_CODES = new Set([
  'INVALID_TWO_FACTOR_COOKIE',
  'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
]);
const WRONG_PASSWORD_CODE = 'INVALID_EMAIL_OR_PASSWORD';

/**
 * Identity & Access: who someone is and whether they are signed in. Better Auth does the
 * work; Identity's classes are the only code that knows it is there.
 */
@Injectable()
export class Authentication {
  constructor(
    @Inject(AUTH_ENGINE) private readonly engine: AuthEngine,
    private readonly limits: SignInLimits,
    private readonly records: SignInRecords,
    private readonly pendingSignIns: PendingSignIns,
    private readonly resets: SecondFactorResets,
    private readonly addresses: UserEmailAddresses,
    private readonly sessions: SessionLookupCache,
    private readonly securityLog: SecurityLog,
  ) {}

  /**
   * Creates the user and sends them a verification link. Signing up with an address that is
   * already registered looks exactly the same, so nobody can find out who uses Omniva.
   */
  async signUp({ email, password }: SignUpRequest, client: ClientContext): Promise<void> {
    await this.limits.admitSignUp(client);
    await this.engine.api.signUpEmail({
      body: { email, password, name: NO_NAME },
      headers: client.headers,
    });
  }

  /**
   * Emails a fresh verification link to an address that has not verified yet. Better Auth
   * answers the same, in the same time, for an unknown or verified address, so nobody can
   * find out who uses Omniva.
   */
  async resendVerification(
    { email }: EmailVerificationResend,
    client: ClientContext,
  ): Promise<void> {
    await this.limits.admitVerificationResend(client);
    if (!(await this.limits.mayEmailVerificationLink(email))) return;
    await this.engine.api.sendVerificationEmail({ body: { email } });
  }

  /**
   * Confirms an address from its emailed link. A new account's link signs the user in; a
   * changed address's link moves the account to it, and the old address is told.
   */
  async verifyEmail(token: string, client: ClientContext): Promise<SessionCookies> {
    const claims = emailVerificationClaims(token);
    const result = await this.engine.api
      .verifyEmail({ query: { token }, headers: client.headers, returnHeaders: true })
      .catch((error: unknown) => {
        if (isAPIError(error))
          throw new InvalidVerificationToken('The link is invalid or expired.');
        throw error;
      });
    const cookies = result.headers.getSetCookie();
    if (claims.isEmailChange && claims.userId !== undefined) {
      const { userId } = claims;
      await this.sessions.forgetSessionsOf(userId);
      await this.securityLog.record(userId, {
        kind: 'email-changed',
        device: client.device,
        notice: { to: claims.email },
      });
      return cookies;
    }
    const owner = await this.addresses.ownerOf(claims.email);
    const isSignedIn = cookies.some(setsSession);
    // Better Auth accepts a genuine link for an address verified already but signs no one in.
    if (!isSignedIn) throw new EmailAlreadyVerified('This address is verified already.');
    if (owner === undefined) return cookies;
    // Whoever follows the link holds the inbox it went to: the account's first sign-in is
    // logged, not announced.
    return [...cookies, await this.records.record(owner.userId, client, { announce: false })];
  }

  /**
   * Signs in with the password. With two-factor sign-in on, the Second factor is still to
   * come, unless a Second-factor reset has waited out its 72 hours, which completes it now.
   */
  async signIn(request: SignInRequest, client: ClientContext): Promise<SignInOutcome> {
    await this.limits.admitSignIn(client);
    await this.limits.refuseWhileLocked(request.email);
    const attempt = await this.passwordSignIn(request, client);
    if (attempt.userId !== undefined) return this.signedIn(attempt.userId, attempt.cookies, client);

    const owner = await this.addresses.ownerOf(request.email);
    if (owner === undefined)
      throw new InvalidCredentials('The email address or password is not right.');
    if (await this.resets.completeIfDue(owner.userId, client.device)) {
      const again = await this.passwordSignIn(request, client);
      if (again.userId !== undefined) return this.signedIn(again.userId, again.cookies, client);
    }
    return {
      isSecondFactorRequired: true,
      cookies: [...attempt.cookies, this.pendingSignIns.rememberCookie(owner.userId)],
    };
  }

  /** Finishes a sign-in with the authenticator app's code or a Recovery code. */
  async completeSecondFactor(
    { method, code }: SecondFactorProof,
    client: ClientContext,
  ): Promise<SessionCookies> {
    await this.limits.admitSignIn(client);
    const { headers } = client;
    // Whose password this browser gave: a wrong code counts toward their Sign-in lockout, so
    // knowing the password buys no more guesses than not knowing it.
    const pendingUserId = this.pendingSignIns.userOf(headers);
    const email =
      pendingUserId === undefined ? undefined : await this.addresses.addressOf(pendingUserId);
    if (email !== undefined) await this.limits.refuseWhileLocked(email);
    const verify = () =>
      method === 'authenticator'
        ? this.engine.api.verifyTOTP({ body: { code }, headers, returnHeaders: true })
        : this.engine.api.verifyBackupCode({ body: { code }, headers, returnHeaders: true });
    const result = await verify().catch(async (error: unknown) => {
      if (!isAPIError(error)) throw error;
      if (SIGN_IN_NOT_STARTED_CODES.has(String(error.body?.code))) {
        throw new SignInNotStarted('Give your password again to sign in.');
      }
      if (email !== undefined) await this.limits.countFailedSignIn(email, client);
      throw new InvalidSecondFactor('That code is not right.');
    });
    const userId = result.response.user.id;
    if (method === 'recovery-code') {
      await this.securityLog.record(userId, {
        kind: 'recovery-code-used',
        device: client.device,
        notice: {},
      });
    }
    return [...result.headers.getSetCookie(), await this.records.record(userId, client)];
  }

  /** Options for signing in with a Passkey, for the browser to hand to WebAuthn. */
  async passkeySignInOptions(client: ClientContext): Promise<PasskeyCeremony> {
    await this.limits.admitSignIn(client);
    const result = await this.engine.api.generatePasskeyAuthenticationOptions({
      headers: client.headers,
      returnHeaders: true,
    });
    return { options: { ...result.response }, cookies: result.headers.getSetCookie() };
  }

  /** Signs in with a Passkey alone: it is something the user has and is, in one. */
  async signInWithPasskey(
    answer: PasskeyAssertion,
    client: ClientContext,
  ): Promise<SessionCookies> {
    await this.limits.admitSignIn(client);
    const result = await this.engine.api
      .verifyPasskeyAuthentication({
        body: { response: webAuthnAssertion(answer) },
        headers: client.headers,
        returnHeaders: true,
      })
      .catch((error: unknown) => {
        if (isAPIError(error))
          throw new PasskeyNotRecognised('That passkey does not sign in here.');
        throw error;
      });
    const userId = result.response.user.id;
    return [...result.headers.getSetCookie(), await this.records.record(userId, client)];
  }

  async signOut(headers: Headers): Promise<SessionCookies> {
    const { user } = await this.lookUpSession(headers);
    const result = await this.engine.api.signOut({ headers, returnHeaders: true });
    if (user !== undefined) await this.sessions.forgetSessionsOf(user.userId);
    return result.headers.getSetCookie();
  }

  /** The signed-in user the request's session cookie belongs to, if it is valid. */
  async lookUpSession(headers: Headers): Promise<SessionLookup> {
    let cookies: SessionCookies = [];
    const owner = await this.sessions.lookUp(headers, async () => {
      const result = await this.engine.api.getSession({ headers, returnHeaders: true });
      cookies = result.headers.getSetCookie();
      if (!result.response) return undefined;
      const { user, session } = result.response;
      return { userId: user.id, email: user.email, sessionId: session.id };
    });
    return { user: owner, cookies };
  }

  /** The user, when the password alone signed them in; none when a Second factor is due. */
  private async passwordSignIn(
    { email, password }: SignInRequest,
    client: ClientContext,
  ): Promise<{ readonly userId: string | undefined; readonly cookies: SessionCookies }> {
    const result = await this.engine.api
      .signInEmail({ body: { email, password }, headers: client.headers, returnHeaders: true })
      .catch(async (error: unknown) => {
        if (!isAPIError(error)) throw error;
        if (error.body?.code === 'EMAIL_NOT_VERIFIED') {
          throw new EmailNotVerified('Verify the email address first; a new link has been sent.');
        }
        if (error.body?.code === WRONG_PASSWORD_CODE) {
          await this.limits.countFailedSignIn(email, client);
        }
        throw new InvalidCredentials('The email address or password is not right.');
      });
    const cookies = result.headers.getSetCookie();
    const { response } = result;
    return { userId: 'user' in response ? response.user.id : undefined, cookies };
  }

  private async signedIn(
    userId: string,
    cookies: SessionCookies,
    client: ClientContext,
  ): Promise<SignInOutcome> {
    return {
      isSecondFactorRequired: false,
      cookies: [...cookies, await this.records.record(userId, client)],
    };
  }
}

/** The answer in WebAuthn's own form, which leaves out what the browser did not give. */
function webAuthnAssertion({
  response: { userHandle, ...response },
  authenticatorAttachment,
  ...answer
}: PasskeyAssertion) {
  return {
    ...answer,
    response: { ...response, ...(userHandle !== undefined && { userHandle }) },
    ...(authenticatorAttachment !== undefined && { authenticatorAttachment }),
  };
}
