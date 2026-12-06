import type { AppConfig } from '../platform/config/app-config.js';

/** The prefix of every cookie Omniva sets, Better Auth's included. */
export const COOKIE_PREFIX = 'omniva';

/** Better Auth's session cookie, under its __Secure- name when served over HTTPS. */
const SESSION_TOKEN = `${COOKIE_PREFIX}.session_token`;

/** The session token a request's Cookie header carries, if it carries one. */
export function sessionTokenIn(headers: Headers): string | undefined {
  return valueIn(headers.get('cookie') ?? '', SESSION_TOKEN, `__Secure-${SESSION_TOKEN}`);
}

/** Whether a Set-Cookie header sets a session, which only signing in does. */
export function setsSession(setCookie: string): boolean {
  const [pair = ''] = setCookie.split(';');
  const separator = pair.indexOf('=');
  const name = pair.slice(0, separator).trim();
  const value = pair.slice(separator + 1).trim();
  return (name === SESSION_TOKEN || name === `__Secure-${SESSION_TOKEN}`) && value !== '';
}

/**
 * A cookie Omniva sets beside Better Auth's, only ever read by the API: HttpOnly, sent on the
 * same site, Secure over HTTPS and on Omniva's cookie domain, like the session cookie.
 */
export class OmnivaCookie {
  private readonly name: string;

  constructor(
    name: string,
    private readonly maxAgeSeconds: number,
  ) {
    this.name = `${COOKIE_PREFIX}.${name}`;
  }

  /** The cookie's value in the request, if the browser sent it. */
  valueIn(headers: Headers): string | undefined {
    return valueIn(headers.get('cookie') ?? '', this.name);
  }

  /** The Set-Cookie header that gives the browser the value. */
  setHeader(value: string, config: AppConfig): string {
    const attributes = [
      `${this.name}=${value}`,
      'Path=/',
      `Max-Age=${String(this.maxAgeSeconds)}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (new URL(config.apiPublicUrl).protocol === 'https:') attributes.push('Secure');
    if (config.cookieDomain !== undefined) attributes.push(`Domain=${config.cookieDomain}`);
    return attributes.join('; ');
  }
}

function valueIn(cookieHeader: string, ...names: readonly string[]): string | undefined {
  for (const pair of cookieHeader.split(';')) {
    const separator = pair.indexOf('=');
    if (separator < 0) continue;
    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    if (names.includes(name) && value !== '') return value;
  }
  return undefined;
}
