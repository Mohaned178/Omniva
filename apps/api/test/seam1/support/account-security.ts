import { AuthenticatorApp } from './authenticator-app.js';
import type { OmnivaHarness } from './omniva-harness.js';
import { PASSWORD, verifiedUser } from './users.js';
import type { Visitor } from './visitor.js';

/** A user signed in on one Device, with the address they signed up with. */
export interface AccountHolder {
  readonly email: string;
  readonly user: Visitor;
}

/** A user who has turned on two-factor sign-in with an authenticator app. */
export interface TwoFactorUser extends AccountHolder {
  readonly app: AuthenticatorApp;
  readonly recoveryCodes: readonly string[];
}

/** A verified user, signed in from a browser of their own. */
export async function accountHolder(omniva: OmnivaHarness): Promise<AccountHolder> {
  const email = await verifiedUser(omniva);
  const user = omniva.visitor();
  await user.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
  return { email, user };
}

/** Sets up an authenticator app and confirms it, as the user does from their settings. */
export async function turnOnTwoFactor(user: Visitor): Promise<{
  readonly app: AuthenticatorApp;
  readonly recoveryCodes: readonly string[];
}> {
  const { data: setup } = await user.api.POST('/v1/account/two-factor/setup', {
    body: { password: PASSWORD },
  });
  if (!setup) throw new Error('Two-factor sign-in could not be set up');
  const app = new AuthenticatorApp(setup.setupUri);
  const confirmed = await user.api.POST('/v1/account/two-factor/confirmation', {
    body: { code: app.code() },
  });
  if (confirmed.response.status !== 204) throw new Error('The authenticator app was refused');
  return { app, recoveryCodes: setup.recoveryCodes };
}

/** A verified user who has turned on two-factor sign-in. */
export async function twoFactorUser(omniva: OmnivaHarness): Promise<TwoFactorUser> {
  const holder = await accountHolder(omniva);
  return { ...holder, ...(await turnOnTwoFactor(holder.user)) };
}

/** Gives the password on a new Device, which then asks for the Second factor. */
export async function passwordGivenOnNewDevice(
  omniva: OmnivaHarness,
  email: string,
  password = PASSWORD,
): Promise<Visitor> {
  const device = omniva.visitor();
  const { response } = await device.api.POST('/v1/auth/sign-in', { body: { email, password } });
  if (response.status !== 202) throw new Error('The sign-in did not ask for a second factor');
  return device;
}

/** Signs in on a new Device with the password and the code the app shows. */
export async function signedInWithApp(
  omniva: OmnivaHarness,
  { email, app }: Pick<TwoFactorUser, 'email' | 'app'>,
): Promise<Visitor> {
  const device = await passwordGivenOnNewDevice(omniva, email);
  await device.api.POST('/v1/auth/sign-in/second-factor', {
    body: { method: 'authenticator', code: app.code() },
  });
  return device;
}

/** The kinds of entry in the user's Security log, newest first. */
export async function securityLogKinds(user: Visitor): Promise<readonly string[]> {
  const { data } = await user.api.GET('/v1/account/security-log');
  return (data ?? []).map(({ kind }) => kind);
}

/** The subjects of every email sent to the address so far, newest first. */
export async function subjectsTo(omniva: OmnivaHarness, email: string): Promise<readonly string[]> {
  return (await omniva.mail.messagesTo(email)).map(({ subject }) => subject);
}

/** The link in the newest email to the address with the subject, as a URL. */
export async function linkInEmail(
  omniva: OmnivaHarness,
  email: string,
  subject: string,
): Promise<URL> {
  const { text } = await omniva.mail.waitForMessageTo(email, { subject });
  const link = /https?:\/\/\S+/.exec(text)?.[0];
  if (link === undefined) throw new Error(`"${subject}" has no link`);
  return new URL(link);
}

/** The token in the newest email's link, as the web page that link opens reads it. */
export async function tokenInEmail(
  omniva: OmnivaHarness,
  email: string,
  subject: string,
): Promise<string> {
  const token = (await linkInEmail(omniva, email, subject)).searchParams.get('token');
  if (token === null) throw new Error(`The link in "${subject}" has no token`);
  return token;
}
