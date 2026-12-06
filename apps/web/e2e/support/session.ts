import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { verificationLinkFor } from './mail';

export const PASSWORD = 'correct horse battery staple';

/** Signs a new visitor up and verifies their email, which opens the first session. */
export async function signUpAndVerify(page: Page): Promise<string> {
  const email = `${randomUUID()}@example.test`;
  await page.goto('/sign-up');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.goto(await verificationLinkFor(email));
  await expect(page).toHaveURL(/\/app\/welcome$/);
  return email;
}

/**
 * Signs a new visitor up, verifies their email, skips the first session and lands them on
 * the Overview; returns the address. Only the first-session journeys take the session itself.
 */
export async function signUpAndEnterApp(page: Page): Promise<string> {
  const email = await signUpAndVerify(page);
  await page.getByRole('link', { name: 'Skip setup' }).click();
  await expect(page).toHaveURL(/\/app$/);
  return email;
}
