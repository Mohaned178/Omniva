import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { PASSWORD, signUpAndEnterApp } from './support/session';

test.describe('Verifying a sender', () => {
  test('a link that is not one Omniva sent says so in plain words and leads back to Settings', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.goto('/verify-sender?token=not-a-link-omniva-sent-at-all');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('That link didn’t work');
    await expect(page.getByRole('main')).toContainText('expired');
    await expectNoAccessibilityViolations(page);
    await page.getByRole('link', { name: 'Back to Settings' }).click();
    await expect(page).toHaveURL(/\/app\/settings$/);
  });

  test('someone who is not signed in is sent to sign in', async ({ page }) => {
    await page.goto('/verify-sender?token=not-a-link-omniva-sent-at-all');
    await expect(page).toHaveURL(/\/sign-in\?next=/);
  });

  test('sign-in only returns to a page of this site, never to another one', async ({ page }) => {
    const email = await signUpAndEnterApp(page);
    await page.context().clearCookies();
    for (const elsewhere of ['https://example.org/', '//example.org/', '/\\example.org']) {
      await page.goto(`/sign-in?next=${encodeURIComponent(elsewhere)}`);
      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page).toHaveURL(/\/app$/);
      await page.context().clearCookies();
    }
  });
});
