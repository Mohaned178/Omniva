import { connection } from 'next/server';

/** Where a security problem is reported in private (SECURITY.md): a GitHub private advisory. */
export const SECURITY_ADVISORY_URL = 'https://github.com/Mohaned178/Omniva/security/advisories/new';

/**
 * The address that answers privacy and data requests, from the `CONTACT_EMAIL` setting; nothing
 * where it is not set. It is site configuration, not anyone's data (ADR 0019), and the same
 * image serves staging and production, so it is read when a page is asked for, never when the
 * app is built: `connection()` is what stops Next.js from freezing the page, and the footer
 * with it, at build time.
 */
export async function contactEmail(): Promise<string | undefined> {
  await connection();
  const address = process.env['CONTACT_EMAIL']?.trim();
  return address === undefined || address === '' ? undefined : address;
}
