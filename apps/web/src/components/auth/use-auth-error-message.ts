import { useTranslations } from 'next-intl';

/** API error codes with their own message; any other code gets a calm fallback. */
const KNOWN_CODES = {
  INVALID_CREDENTIALS: 'invalidCredentials',
  EMAIL_NOT_VERIFIED: 'emailNotVerified',
  UNTRUSTED_ORIGIN: 'untrustedOrigin',
  SIGN_IN_LOCKED: 'signInLocked',
  TOO_MANY_ATTEMPTS: 'tooManyAttempts',
  SIGN_UP_LIMIT_REACHED: 'signUpLimitReached',
  INVALID_SECOND_FACTOR: 'invalidSecondFactor',
  SIGN_IN_NOT_STARTED: 'signInNotStarted',
  PASSKEY_NOT_RECOGNISED: 'passkeyNotRecognised',
  INVALID_PASSKEY: 'invalidPasskey',
  INVALID_RESET_LINK: 'invalidResetLink',
  REAUTHENTICATION_FAILED: 'reauthenticationFailed',
  INVALID_CODE: 'invalidCode',
  PASSKEY_CANCELLED: 'passkeyCancelled',
} as const;

function isKnown(code: string | undefined): code is keyof typeof KNOWN_CODES {
  return code !== undefined && Object.hasOwn(KNOWN_CODES, code);
}

/** Turns an API error code into what the person reads; unknown codes get a calm fallback. */
export function useAuthErrorMessage(): (code: string | undefined) => string {
  const t = useTranslations('auth.errors');
  return (code) => t(isKnown(code) ? KNOWN_CODES[code] : 'unexpected');
}
