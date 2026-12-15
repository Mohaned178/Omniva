import { createHmac, randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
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

test.describe('Calendar feed', () => {
  test('is off until the user turns it on, says what leaves Omniva first, then gives a secret link that can be copied, replaced and turned off', async ({
    page,
    context,
  }, testInfo) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    const feed = page.getByRole('region', { name: 'Calendar feed' });
    const feedSwitch = feed.getByRole('switch', { name: 'Show my dates in another calendar app' });
    const link = feed.getByTestId('calendar-feed-link');

    // Off by default, with what would leave Omniva said before the switch is touched.
    await expect(feedSwitch).not.toBeChecked();
    await expect(feed).toContainText('your dates and events leave Omniva');
    await expect(link).toHaveCount(0);
    await keepScreenshot(page, 'settings-calendar-feed-off', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await feedSwitch.click();
    await expect(feedSwitch).toBeChecked();
    await expect(link).toBeVisible();
    await keepScreenshot(page, 'settings-calendar-feed-on', testInfo.project.name);
    const firstUrl = (await link.textContent()) ?? '';
    const feedResponse = await page.request.get(firstUrl);
    expect(feedResponse.status()).toBe(200);
    expect(await feedResponse.text()).toContain('BEGIN:VCALENDAR');
    await expectNoAccessibilityViolations(page);

    // Minimal titles to begin with; the choice is kept.
    await expect(feed.getByRole('radio', { name: 'Minimal titles' })).toBeChecked();
    await feed.getByRole('radio', { name: 'Full titles' }).click();
    await expect(feed.getByRole('radio', { name: 'Full titles' })).toBeChecked();
    await page.reload();
    await expect(feed.getByRole('radio', { name: 'Full titles' })).toBeChecked();
    await expect(link).toHaveText(firstUrl);

    await feed.getByRole('button', { name: 'Copy' }).click();
    await expect(feed.getByRole('status').filter({ hasText: 'Link copied.' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(firstUrl);

    // A new link asks first, and the old one stops working at once.
    await feed.getByRole('button', { name: 'Make a new link' }).click();
    const dialog = page.getByRole('dialog', { name: 'Make a new link?' });
    await keepScreenshot(page, 'settings-calendar-feed-replace', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
    await dialog.getByRole('button', { name: 'Keep the old link' }).click();
    await expect(dialog).toBeHidden();
    await expect(link).toHaveText(firstUrl);
    await feed.getByRole('button', { name: 'Make a new link' }).click();
    await dialog.getByRole('button', { name: 'Make a new link' }).click();
    await expect(link).not.toHaveText(firstUrl);
    const secondUrl = (await link.textContent()) ?? '';
    expect((await page.request.get(firstUrl)).status()).toBe(404);
    expect((await page.request.get(secondUrl)).status()).toBe(200);

    await feedSwitch.click();
    await expect(feedSwitch).not.toBeChecked();
    await expect(link).toHaveCount(0);
    expect((await page.request.get(secondUrl)).status()).toBe(404);
  });

  test('the Calendar page leads to it', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Calendar');

    await page.getByRole('link', { name: 'Show these dates in your own calendar' }).click();

    await expect(page).toHaveURL(/\/app\/settings#calendar-feed$/);
    await expect(page.getByRole('region', { name: 'Calendar feed' })).toBeVisible();
  });
});

test.describe('Your data', () => {
  const PASSWORD = 'correct horse battery staple';

  async function openYourData(page: Page) {
    await openAppLink(page, 'Settings');
    const card = page.getByRole('region', { name: 'Your data' });
    await expect(card).toBeVisible();
    return card;
  }

  test('a user says what the ZIP holds and leaves out, confirms it is them, and downloads their export once it is ready', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const card = await openYourData(page);

    await expect(card).toContainText('What is in the ZIP');
    await expect(card).toContainText('The Activity Timeline');
    await expect(card).toContainText('What you snoozed or marked handled on a reminder');
    await expect(card).toContainText('Your saved searches');
    await keepScreenshot(page, 'settings-your-data', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await card.getByRole('button', { name: 'Download my data' }).click();
    const form = card.getByRole('form', { name: 'Download my data' });
    await keepScreenshot(page, 'settings-download-confirm', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
    await form.getByLabel('Current password').fill('not the password');
    await form.getByRole('button', { name: 'Prepare my export' }).click();
    await expect(form.getByRole('alert')).toContainText('That password or code isn’t right');

    await form.getByLabel('Current password').fill(PASSWORD);
    await form.getByRole('button', { name: 'Prepare my export' }).click();
    await expect(card.getByText(/^Your export is ready \(/)).toBeVisible();
    await expect(card.getByText(/You can download it until/)).toBeVisible();
    await keepScreenshot(page, 'settings-download-ready', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    // What the page says comes from the API: it is still there after a reload.
    await page.reload();
    await expect(card.getByText(/^Your export is ready \(/)).toBeVisible();

    const download = page.waitForEvent('download');
    await card.getByRole('button', { name: 'Download the ZIP' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('omniva-export.zip');
    const chunks: Buffer[] = [];
    for await (const chunk of await saved.createReadStream()) chunks.push(chunk as Buffer);
    // A ZIP file starts with "PK".
    expect(Buffer.concat(chunks).subarray(0, 2).toString('latin1')).toBe('PK');
  });

  test('says an export is being prepared, that it failed, or that it has ended, as the API reports', async ({
    page,
  }, testInfo) => {
    let status: 'preparing' | 'failed' | 'expired' = 'preparing';
    await page.route('**/v1/workspaces/*/exports', (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      return route.fulfill({
        json: {
          exports: [
            {
              id: '8f6d3f0a-6b0e-4a43-9d57-2f7c5d0e1c11',
              status,
              requestedAt: new Date().toISOString(),
              expiresAt: null,
              sizeBytes: null,
            },
          ],
        },
      });
    });
    await signUpAndEnterApp(page);
    const card = await openYourData(page);

    await expect(card.getByRole('status')).toContainText('Preparing your export.');
    await expect(card.getByRole('button', { name: 'Download the ZIP' })).toHaveCount(0);
    await keepScreenshot(page, 'settings-download-preparing', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    status = 'failed';
    await page.reload();
    await expect(card.getByRole('status')).toContainText('couldn’t be made. Ask for it again.');

    status = 'expired';
    await page.reload();
    await expect(card.getByRole('status')).toContainText('is no longer available');
    await expect(card.getByRole('status')).toContainText('you deleted a record since');
    await keepScreenshot(page, 'settings-download-expired', testInfo.project.name);
  });

  test('says an export cannot be loaded, and offers to try again', async ({ page }) => {
    await page.route('**/v1/workspaces/*/exports', (route) =>
      route.request().method() === 'GET' ? route.abort() : route.continue(),
    );
    await signUpAndEnterApp(page);
    const card = await openYourData(page);

    await expect(card.getByRole('alert')).toContainText('can’t be shown right now', {
      timeout: 20_000,
    });
    await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('a user deletes their account after confirming it is them, and cannot sign in again', async ({
    page,
  }, testInfo) => {
    const email = await signUpAndEnterApp(page);
    const card = await openYourData(page);

    await card.getByRole('button', { name: 'Delete account' }).click();
    const form = card.getByRole('form', { name: 'Delete account' });
    // Said plainly before anything is asked: what deleting means, and a way to take a copy first.
    await expect(form).toContainText(
      'It is gone from live systems at once and from backups within 14 days.',
    );
    await expect(form.getByRole('link', { name: 'Download my data' })).toHaveAttribute(
      'href',
      '#download-my-data',
    );
    await keepScreenshot(page, 'settings-delete-account', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await form.getByLabel('Current password').fill('not the password');
    await form.getByRole('button', { name: 'Delete my account for good' }).click();
    await expect(form.getByRole('alert')).toContainText('That password or code isn’t right');
    await expect(page).toHaveURL(/\/app\/settings/);

    await form.getByLabel('Current password').fill(PASSWORD);
    await form.getByRole('button', { name: 'Delete my account for good' }).click();

    await expect(page).toHaveURL(/\/account-deleted$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Your account is deleted' }),
    ).toBeVisible();
    await keepScreenshot(page, 'account-deleted', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await page.goto('/sign-in');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'don’t match' })).toBeVisible();
    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
