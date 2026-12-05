import { z } from 'zod';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './sign-up-request.js';

/** Codes are short; the bound only keeps a junk body from being compared at length. */
const MAX_CODE_LENGTH = 64;
const MAX_PASSKEY_NAME_LENGTH = 80;

/** A Second factor given in place of an authenticator app's code (GLOSSARY.md). */
export const SecondFactorProofSchema = z
  .object({
    method: z.enum(['authenticator', 'recovery-code']),
    code: z.string().trim().min(1).max(MAX_CODE_LENGTH),
  })
  .meta({ id: 'SecondFactorProof' });
export type SecondFactorProof = z.infer<typeof SecondFactorProofSchema>;

/**
 * Re-authentication (GLOSSARY.md): the password again, and the Second factor too when
 * two-factor sign-in is on, given with the sensitive change it allows.
 */
export const ReauthenticationSchema = z
  .object({
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    secondFactor: SecondFactorProofSchema.optional(),
  })
  .meta({ id: 'Reauthentication' });
export type Reauthentication = z.infer<typeof ReauthenticationSchema>;

/** The password was right; the Second factor is still to come (sign-in, then second-factor). */
export const SignInChallengeSchema = z
  .object({ secondFactorRequired: z.literal(true) })
  .meta({ id: 'SignInChallenge' });
export type SignInChallenge = z.infer<typeof SignInChallengeSchema>;

/** What the browser hands to WebAuthn, or what WebAuthn hands back, passed through as is. */
export const WebAuthnDataSchema = z
  .record(z.string(), z.unknown())
  .meta({ id: 'WebAuthnData', description: 'WebAuthn options or a credential, as JSON' });
export type WebAuthnData = z.infer<typeof WebAuthnDataSchema>;

/** A Passkey's answer to a sign-in challenge, as WebAuthn gives it (AuthenticationResponseJSON). */
export const PasskeyAssertionSchema = z
  .object({
    id: z.string(),
    rawId: z.string(),
    type: z.literal('public-key'),
    response: z.object({
      clientDataJSON: z.string(),
      authenticatorData: z.string(),
      signature: z.string(),
      userHandle: z.string().optional(),
    }),
    authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
    clientExtensionResults: z.record(z.string(), z.unknown()),
  })
  .meta({ id: 'PasskeyAssertion' });
export type PasskeyAssertion = z.infer<typeof PasskeyAssertionSchema>;

export const PasskeySignInRequestSchema = z
  .object({ response: PasskeyAssertionSchema })
  .meta({ id: 'PasskeySignInRequest' });
export type PasskeySignInRequest = z.infer<typeof PasskeySignInRequestSchema>;

export const AddPasskeyRequestSchema = z
  .object({
    response: WebAuthnDataSchema,
    /** What the user calls it, such as "Laptop"; unnamed passkeys show where they came from. */
    name: z.string().trim().min(1).max(MAX_PASSKEY_NAME_LENGTH).optional(),
  })
  .meta({ id: 'AddPasskeyRequest' });
export type AddPasskeyRequest = z.infer<typeof AddPasskeyRequestSchema>;

export const PasskeySchema = z
  .object({ id: z.string(), name: z.string().nullable(), addedAt: z.iso.datetime() })
  .meta({ id: 'Passkey' });
export type Passkey = z.infer<typeof PasskeySchema>;

/** A Second-factor reset waiting to complete, unless the user cancels it. */
export const SecondFactorResetWaitSchema = z
  .object({ completesAt: z.iso.datetime() })
  .meta({ id: 'SecondFactorResetWait' });
export type SecondFactorResetWait = z.infer<typeof SecondFactorResetWaitSchema>;

/** How the user's sign-in is protected. */
export const SecurityOverviewSchema = z
  .object({
    twoFactor: z.object({ isOn: z.boolean(), recoveryCodesLeft: z.number().int().min(0) }),
    passkeys: z.array(PasskeySchema),
    secondFactorReset: SecondFactorResetWaitSchema.nullable(),
  })
  .meta({ id: 'SecurityOverview' });
export type SecurityOverview = z.infer<typeof SecurityOverviewSchema>;

/** An authenticator app to set up: a link for its QR code, the same key to type in, and codes. */
export const TwoFactorSetupSchema = z
  .object({
    setupUri: z.string(),
    secret: z.string(),
    /** Shown once: they work as soon as the app is confirmed. */
    recoveryCodes: z.array(z.string()),
  })
  .meta({ id: 'TwoFactorSetup' });
export type TwoFactorSetup = z.infer<typeof TwoFactorSetupSchema>;

export const TwoFactorConfirmationSchema = z
  .object({ code: z.string().trim().min(1).max(MAX_CODE_LENGTH) })
  .meta({ id: 'TwoFactorConfirmation' });
export type TwoFactorConfirmation = z.infer<typeof TwoFactorConfirmationSchema>;

export const RecoveryCodesSchema = z
  .object({ recoveryCodes: z.array(z.string()) })
  .meta({ id: 'RecoveryCodes' });
export type RecoveryCodes = z.infer<typeof RecoveryCodesSchema>;

export const ChangePasswordRequestSchema = ReauthenticationSchema.extend({
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
}).meta({ id: 'ChangePasswordRequest' });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const ChangeEmailRequestSchema = ReauthenticationSchema.extend({
  newEmail: z.email(),
}).meta({ id: 'ChangeEmailRequest' });
export type ChangeEmailRequest = z.infer<typeof ChangeEmailRequestSchema>;

export const PasswordResetRequestSchema = z
  .object({ email: z.email() })
  .meta({ id: 'PasswordResetRequest' });
export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;

export const PasswordResetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  })
  .meta({ id: 'PasswordReset' });
export type PasswordReset = z.infer<typeof PasswordResetSchema>;

/** The token from a link Omniva emailed about a Second-factor reset. */
export const SecondFactorResetLinkSchema = z
  .object({ token: z.string().min(1) })
  .meta({ id: 'SecondFactorResetLink' });
export type SecondFactorResetLink = z.infer<typeof SecondFactorResetLinkSchema>;

/** One place the user is signed in (GLOSSARY.md, Device). */
export const DeviceSchema = z
  .object({
    id: z.string(),
    /** Browser and system, such as "Firefox on Windows". */
    description: z.string(),
    signedInAt: z.iso.datetime(),
    lastActiveAt: z.iso.datetime(),
    isThisDevice: z.boolean(),
  })
  .meta({ id: 'Device' });
export type Device = z.infer<typeof DeviceSchema>;

export const DeviceListSchema = z.array(DeviceSchema).meta({ id: 'DeviceList' });

/** What a Security log entry records. */
export const SecurityEventKindSchema = z
  .enum([
    'signed-in',
    'sign-in-locked',
    'device-signed-out',
    'other-devices-signed-out',
    'password-changed',
    'password-reset',
    'email-changed',
    'two-factor-turned-on',
    'two-factor-turned-off',
    'recovery-codes-renewed',
    'recovery-code-used',
    'passkey-added',
    'passkey-removed',
    'second-factor-reset-started',
    'second-factor-reset-cancelled',
    'second-factor-reset-completed',
    /** Recorded by the full export (spec L137), which needs Re-authentication too. */
    'full-export-made',
  ])
  .meta({ id: 'SecurityEventKind' });
export type SecurityEventKind = z.infer<typeof SecurityEventKindSchema>;

export const SecurityLogEntrySchema = z
  .object({
    id: z.string(),
    kind: SecurityEventKindSchema,
    /** The Device it happened on, when it happened on one. */
    device: z.string().nullable(),
    occurredAt: z.iso.datetime(),
  })
  .meta({ id: 'SecurityLogEntry' });
export type SecurityLogEntry = z.infer<typeof SecurityLogEntrySchema>;

export const SecurityLogSchema = z.array(SecurityLogEntrySchema).meta({ id: 'SecurityLog' });

/** Better Auth's ids are random text, not UUIDs. */
const MAX_IDENTITY_ID_LENGTH = 64;

export const DeviceIdSchema = z
  .string()
  .min(1)
  .max(MAX_IDENTITY_ID_LENGTH)
  .meta({ id: 'DeviceId', description: 'A Device, which is one session' });

export const PasskeyIdSchema = z
  .string()
  .min(1)
  .max(MAX_IDENTITY_ID_LENGTH)
  .meta({ id: 'PasskeyId' });
