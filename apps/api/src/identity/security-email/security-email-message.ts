import type { SecurityEmail, NotifiedEvent, SecurityNotice } from './security-email-queue.js';

/** The subject and plain text of one email. */
export interface SecurityEmailMessage {
  readonly subject: string;
  readonly text: string;
}

/** The web pages each link opens; they confirm the token with the API by a POST. */
const RESET_PASSWORD_PATH = '/reset-password';
const VERIFY_EMAIL_PATH = '/verify-email';
const SECOND_FACTOR_RESET_PATH = '/second-factor-reset';
const SECOND_FACTOR_RESET_CANCEL_PATH = '/second-factor-reset/cancel';
const FORGOT_PASSWORD_PATH = '/forgot-password';

/** Times in these emails are in UTC: the user's time zone belongs to a workspace. */
const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'UTC',
});

interface NoticeWording {
  readonly subject: string;
  /** What happened, in a sentence or two. */
  readonly lines: (notice: SecurityNotice, links: Links) => readonly string[];
}

/** Builds links into the web app. */
class Links {
  constructor(private readonly webOrigin: string) {}

  to(path: string, token?: string): string {
    const link = new URL(path, this.webOrigin);
    if (token !== undefined) link.searchParams.set('token', token);
    return link.toString();
  }
}

const IF_NOT_YOU = (links: Links): string =>
  `If this was not you, reset your password at ${links.to(FORGOT_PASSWORD_PATH)} and sign out the Devices you do not know in Settings, under Security.`;

/** One wording per event that is announced (spec A15), so a new event adds an entry here. */
const NOTICES: Readonly<Record<NotifiedEvent, NoticeWording>> = {
  'signed-in': {
    subject: 'New sign-in to your Omniva account',
    lines: (notice) => [
      `Someone signed in to your Omniva account from ${deviceOf(notice)} on ${timeOf(notice)}.`,
      'If this was you, there is nothing to do.',
    ],
  },
  'sign-in-locked': {
    subject: 'Sign-in to your Omniva account is paused',
    lines: (_notice, links) => [
      'Someone entered a wrong password or sign-in code for your Omniva account several times, so signing in to it is paused for up to 15 minutes.',
      `If you have forgotten your password, reset your password at ${links.to(FORGOT_PASSWORD_PATH)}: a reset ends the pause at once.`,
      'If it wasn’t you and a sign-in code was wrong, someone knows your password: change it.',
    ],
  },
  'password-changed': {
    subject: 'Your Omniva password was changed',
    lines: (notice) => [
      `The password for your Omniva account was changed from ${deviceOf(notice)} on ${timeOf(notice)}. Your other Devices were signed out.`,
    ],
  },
  'password-reset': {
    subject: 'Your Omniva password was reset',
    lines: (notice) => [
      `The password for your Omniva account was reset with an emailed link on ${timeOf(notice)}.`,
      devicesLine(notice),
      'If it wasn’t you, someone can read your email: secure your email account, then reset your Omniva password again.',
    ],
  },
  'email-changed': {
    subject: 'Your Omniva email address was changed',
    lines: (notice) => [
      `Your Omniva account now uses another email address, since ${timeOf(notice)}. Omniva will no longer write to this one.`,
    ],
  },
  'two-factor-turned-on': {
    subject: 'Two-factor sign-in is on for your Omniva account',
    lines: () => [
      'Signing in to your Omniva account now also asks for a code from your authenticator app, or one of your recovery codes.',
    ],
  },
  'two-factor-turned-off': {
    subject: 'Two-factor sign-in is off for your Omniva account',
    lines: (notice) => [
      `Two-factor sign-in was turned off from ${deviceOf(notice)} on ${timeOf(notice)}. Your password alone now signs in.`,
    ],
  },
  'recovery-codes-renewed': {
    subject: 'New recovery codes for your Omniva account',
    lines: () => ['Your recovery codes were replaced with new ones. The old codes no longer work.'],
  },
  'recovery-code-used': {
    subject: 'A recovery code was used to sign in to Omniva',
    lines: (notice) => [
      `One of your recovery codes was used to sign in from ${deviceOf(notice)} on ${timeOf(notice)}. It cannot be used again.`,
    ],
  },
  'passkey-added': {
    subject: 'A passkey was added to your Omniva account',
    lines: (notice) => [
      `A passkey was added from ${deviceOf(notice)} on ${timeOf(notice)}. It signs in to your account on its own.`,
    ],
  },
  'passkey-removed': {
    subject: 'A passkey was removed from your Omniva account',
    lines: (notice) => [`A passkey was removed on ${timeOf(notice)}. It no longer signs in.`],
  },
  'full-export-made': {
    subject: 'A full export of your Omniva data was made',
    lines: (notice) => [
      `A full export of everything in your Omniva account was made from ${deviceOf(notice)} on ${timeOf(notice)}.`,
      'If it wasn’t you, change your password and sign out your other Devices in Settings.',
    ],
  },
  'second-factor-reset-started': {
    subject: 'Two-factor sign-in will be turned off in 72 hours',
    lines: (notice, links) => [
      `Someone who knows your password and can read this inbox asked to turn off two-factor sign-in for your Omniva account. It will be turned off on ${completionOf(notice)}.`,
      `If this was not you, cancel it now: ${links.to(SECOND_FACTOR_RESET_CANCEL_PATH, notice.secondFactorReset?.cancellationToken)}`,
      'Then change your password, because whoever asked knows it.',
    ],
  },
  'second-factor-reset-cancelled': {
    subject: 'The two-factor reset for your Omniva account was cancelled',
    lines: () => ['Two-factor sign-in stays on. Nothing else changed.'],
  },
  'second-factor-reset-completed': {
    subject: 'Your two-factor reset is complete',
    lines: (notice) => [
      `Two-factor sign-in was turned off on ${timeOf(notice)}, 72 hours after the reset was confirmed. Turn it on again with a new authenticator app in Settings, under Security.`,
    ],
  },
};

/** Writes the email for a queued job. */
export function securityEmailMessage(
  email: SecurityEmail,
  webOrigin: string,
): SecurityEmailMessage {
  const links = new Links(webOrigin);
  switch (email.kind) {
    case 'password-reset-link':
      return {
        subject: 'Reset your Omniva password',
        text: paragraphs([
          'Open this link to choose a new password for your Omniva account:',
          links.to(RESET_PASSWORD_PATH, email.token),
          'The link works for one hour. Choosing a new password signs out every Device, unless two-factor sign-in is on. If you did not ask for this, you can ignore this email.',
        ]),
      };
    case 'email-change-link':
      return {
        subject: 'Confirm your new email address for Omniva',
        text: paragraphs([
          'Open this link to use this address for your Omniva account:',
          links.to(VERIFY_EMAIL_PATH, email.token),
          'If you did not ask for this, you can ignore this email.',
        ]),
      };
    case 'second-factor-reset-link':
      return {
        subject: 'Confirm your two-factor reset',
        text: paragraphs([
          'You asked to turn off two-factor sign-in because you lost your authenticator app and your recovery codes. Open this link to confirm:',
          links.to(SECOND_FACTOR_RESET_PATH, email.token),
          'For your safety, two-factor sign-in is turned off 72 hours after you confirm, and we tell you about it everywhere until then. The link works for one hour. If you did not ask for this, someone knows your password: change it now.',
        ]),
      };
    case 'security-notice': {
      const wording = NOTICES[email.event];
      return {
        subject: wording.subject,
        text: paragraphs([...wording.lines(email, links), IF_NOT_YOU(links)]),
      };
    }
    default:
      return unknownEmail(email);
  }
}

function deviceOf({ device }: SecurityNotice): string {
  return device ?? 'an unknown device';
}

function timeOf({ occurredAt }: SecurityNotice): string {
  return `${TIME_FORMAT.format(new Date(occurredAt))} UTC`;
}

function devicesLine({ devicesSignedOut }: SecurityNotice): string {
  if (devicesSignedOut === undefined) return 'Any pause on signing in was lifted.';
  return devicesSignedOut
    ? 'Every Device was signed out, and any pause on signing in was lifted.'
    : 'Your Devices stayed signed in, because two-factor sign-in is on, and any pause on signing in was lifted.';
}

function completionOf({ secondFactorReset }: SecurityNotice): string {
  if (secondFactorReset === undefined) return 'in 72 hours';
  return `${TIME_FORMAT.format(new Date(secondFactorReset.completesAt))} UTC`;
}

function paragraphs(lines: readonly string[]): string {
  return lines.join('\n\n');
}

function unknownEmail(email: never): never {
  throw new Error(`No wording for ${JSON.stringify(email)}`);
}
