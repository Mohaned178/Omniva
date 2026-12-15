import { passkey } from '@better-auth/passkey';
import { Logger } from '@nestjs/common';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@omniva/schemas';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins';
import type { AppConfig } from '../platform/config/app-config.js';
import type { DatabaseClient } from '../platform/database/database-client.js';
import { emailVerificationClaims } from './email-verification-claims.js';
import { COOKIE_PREFIX } from './omniva-cookies.js';

/** A verification link stays usable for a day, so it survives a slow inbox. */
const VERIFICATION_LINK_LIFETIME_SECONDS = 24 * 60 * 60;
/** A password-reset link works for an hour: long enough to reach, short enough to go stale. */
const PASSWORD_RESET_LINK_LIFETIME_SECONDS = 60 * 60;
/** How many Recovery codes a user holds at a time (GLOSSARY.md). */
const RECOVERY_CODE_COUNT = 10;
const PRODUCT_NAME = 'Omniva';

export interface AuthEngineDependencies {
  readonly config: AppConfig;
  readonly database: DatabaseClient;
  /** Queues the verification email for an address, with the token its link carries. */
  readonly sendVerificationEmail: (email: string, token: string) => Promise<void>;
  /** Queues the link that confirms a new email address, to that address. */
  readonly sendEmailChangeLink: (newEmail: string, token: string) => Promise<void>;
  /** Queues the password-reset link to the address. */
  readonly sendPasswordResetLink: (email: string, token: string) => Promise<void>;
  /** Makes sure a user has their personal workspace; safe to call more than once. */
  readonly provisionPersonalWorkspace: (userId: string) => Promise<void>;
  /** Signs out what must be signed out after a reset, and tells the user. */
  readonly onPasswordReset: (user: { id: string; email: string }) => Promise<void>;
}

/**
 * Better Auth, configured for Omniva (spec, D3; ADR 0016): email and password, with optional
 * authenticator-app codes, Recovery codes and Passkeys; a verified email before any session;
 * sessions in PostgreSQL behind secure HTTP-only cookies shared by the web app and API
 * subdomains. Rate limits, Re-authentication and the Security log are Omniva's own.
 */
export function createAuthEngine(dependencies: AuthEngineDependencies) {
  const { config, database } = dependencies;
  const logger = new Logger('BetterAuth');

  return betterAuth({
    appName: PRODUCT_NAME,
    baseURL: config.apiPublicUrl,
    secret: config.authSecret,
    trustedOrigins: [config.webOrigin],
    database: prismaAdapter(database, { provider: 'postgresql', transaction: true }),
    // Better Auth's "account" is a sign-in method; Omniva keeps "Account" for financial
    // accounts only (GLOSSARY.md).
    account: { modelName: 'userCredential' },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      sendResetPassword: ({ user, token }) => dependencies.sendPasswordResetLink(user.email, token),
      resetPasswordTokenExpiresIn: PASSWORD_RESET_LINK_LIFETIME_SECONDS,
      // onPasswordReset decides which Devices are signed out (auth-engine.provider.ts).
      revokeSessionsOnPasswordReset: false,
      onPasswordReset: ({ user }) => dependencies.onPasswordReset(user),
    },
    emailVerification: {
      sendOnSignUp: true,
      // Trying to sign in unverified sends a fresh link, so a lost email never strands anyone.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: VERIFICATION_LINK_LIFETIME_SECONDS,
      // Better Auth sends both kinds of link through here; the token says which it is.
      sendVerificationEmail: ({ user, token }) =>
        emailVerificationClaims(token).isEmailChange
          ? dependencies.sendEmailChangeLink(user.email, token)
          : dependencies.sendVerificationEmail(user.email, token),
      // Repeats provisioning in case the attempt at sign-up failed after the user was saved,
      // so nobody is ever signed in without a personal workspace.
      afterEmailVerification: (user) => dependencies.provisionPersonalWorkspace(user.id),
    },
    // A new address takes effect only once a link sent to it is followed.
    user: { changeEmail: { enabled: true } },
    // Omniva asks for Re-authentication with each sensitive change instead of trusting a
    // recently created session (GLOSSARY.md, Re-authentication).
    session: { freshAge: 0 },
    databaseHooks: {
      user: {
        create: { after: (user) => dependencies.provisionPersonalWorkspace(user.id) },
      },
    },
    plugins: [
      twoFactor({
        issuer: PRODUCT_NAME,
        backupCodeOptions: { amount: RECOVERY_CODE_COUNT },
      }),
      passkey({
        rpName: PRODUCT_NAME,
        // Passkeys belong to the site the web app is on, and only its pages may use them.
        rpID: config.cookieDomain ?? new URL(config.webOrigin).hostname,
        origin: config.webOrigin,
      }),
    ],
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: new URL(config.apiPublicUrl).protocol === 'https:',
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      ...(config.cookieDomain && {
        crossSubDomainCookies: { enabled: true, domain: config.cookieDomain },
      }),
    },
    // Omniva's rate limits use Redis, falling back to PostgreSQL (spec, D3).
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    // Better Auth's messages can quote email addresses, so only errors are logged and only
    // their message, never their arguments (CODING_STANDARDS §7).
    logger: {
      level: 'error',
      log: (_level, message) => {
        logger.error(message);
      },
    },
  });
}

export type AuthEngine = ReturnType<typeof createAuthEngine>;

/** The DI token for the one Better Auth instance, private to Identity & Access. */
export const AUTH_ENGINE = Symbol('AUTH_ENGINE');
