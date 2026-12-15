import { createHmac, randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { API_URL, EMAIL_EVENTS_SIGNING_KEY } from './support/api';
import { subjectsTo } from './support/mail';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { keepScreenshot } from './support/screenshot';

/** The mail provider reports a bounce for the address, signed as it signs (Mailgun). */
async function providerReportsBounce(address: string): Promise<void> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const token = randomBytes(25).toString('hex');
  const signature = createHmac('sha256', EMAIL_EVENTS_SIGNING_KEY)
    .update(timestamp + token)
    .digest('hex');
  const response = await fetch(`${API_URL}/v1/email-events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      signature: { timestamp, token, signature },
      'event-data': { event: 'failed', severity: 'permanent', recipient: address },
    }),
  });
  expect(response.status).toBe(204);
}

test.describe('Settings', () => {
  test.use({ timezoneId: 'Europe/Berlin' });

  test('a new user takes their device’s time zone in one step, then sets quiet hours and sends a test notification', async ({
    page,
  }, testInfo) => {
    const email = await signUpAndEnterApp(page);

    const prompt = page.getByRole('region', { name: 'Your time zone' });
    await expect(prompt).toContainText('UTC');
    await expectNoAccessibilityViolations(page);
    await prompt.getByRole('button', { name: 'Use Europe/Berlin' }).click();
    await expect(prompt).toBeHidden();

    await openAppLink(page, 'Settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
    await expect(page.getByLabel('Time zone', { exact: true })).toHaveValue('Europe/Berlin');
    await expect(page.getByLabel('Keep quiet hours')).toBeChecked();
    await expect(page.getByLabel('From')).toHaveValue('22:00');
    await page.getByLabel('From').fill('23:30');
    await page.getByLabel('Until').fill('06:45');
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('From')).toHaveValue('23:30');
    await expect(page.getByLabel('Until')).toHaveValue('06:45');

    const delivery = page.getByRole('region', { name: 'Email delivery' });
    await expect(delivery.getByText('Can’t find it? Check your spam folder.')).toBeVisible();
    await keepScreenshot(page, 'settings-email-delivery', testInfo.project.name);
    await page.getByRole('button', { name: 'Send a test notification' }).click();
    await expect(page.getByRole('status').filter({ hasText: `sent to ${email}` })).toBeVisible();
    await expect.poll(() => subjectsTo(email)).toContain('Test notification from Omniva');
    await expectNoAccessibilityViolations(page);
  });

  test('a server that cannot receive forwarded email shows no forwarding in the cards or the menu', async ({
    page,
  }, testInfo) => {
    // The session says what a server with no EMAIL_INTAKE_DOMAIN says; Seam 1 proves the API side.
    await page.route('**/v1/session', async (route) => {
      const real = await route.fetch();
      const session = (await real.json()) as Record<string, unknown>;
      await route.fulfill({
        response: real,
        json: { ...session, isEmailForwardingAvailable: false },
      });
    });
    await signUpAndEnterApp(page);

    await openAppLink(page, 'Settings');

    await expect(page.getByRole('region', { name: 'Email delivery' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Sign-in and security' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Email forwarding' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Email forwarding' })).toHaveCount(0);
    await keepScreenshot(page, 'settings-forwarding-off', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
  });

  test('a user whose emails bounce is told, wherever they are in the app', async ({ page }) => {
    const email = await signUpAndEnterApp(page);

    await providerReportsBounce(email);
    await page.reload();

    const notice = page.getByRole('alert').filter({ hasText: email });
    await expect(notice).toContainText('aren’t reaching you');
    await expectNoAccessibilityViolations(page);
    await notice.getByRole('link', { name: 'Check your email settings' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  });

  test('settings says who is signed in under "Your sign-in" and says so when email delivery cannot load', async ({
    page,
  }) => {
    // Set before sign-up: the app shell asks for email delivery as soon as it opens, and Settings
    // would otherwise show that answer from the cache.
    await page.route('**/v1/email-delivery', (route) => route.abort());
    const email = await signUpAndEnterApp(page);

    await openAppLink(page, 'Settings');
    const signIn = page.getByRole('region', { name: 'Your sign-in' });
    await expect(signIn).toContainText(`${email} · verified`);
    await expect(signIn.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Account', exact: true })).toHaveCount(0);

    const delivery = page.getByRole('region', { name: 'Email delivery' });
    // The failed request is retried a few times before the card gives up.
    await expect(delivery.getByRole('alert')).toContainText('can’t be shown right now', {
      timeout: 20_000,
    });
    await expect(delivery.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
