import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { subjectsTo, verificationLinkFor } from './support/mail';
import { expectSignedInAs, signOutOfApp } from './support/app-nav';
import { expectOnOverview } from './support/overview';
import { keepScreenshot } from './support/screenshot';

const PASSWORD = 'correct horse battery staple';

test.describe('signing up', () => {
  test('a visitor signs up, verifies their email and starts in the first session, then signs out and back in', async ({
    page,
  }, testInfo) => {
    const email = `${randomUUID()}@example.test`;

    await page.goto('/sign-up');
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText('Can’t find it? Check your spam folder.')).toBeVisible();
    await keepScreenshot(page, 'check-your-email', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await page.goto(await verificationLinkFor(email));
    // A new user's first visit is the first session; it can be skipped at once.
    await expect(page).toHaveURL(/\/app\/welcome$/);
    await page.getByRole('link', { name: 'Skip setup' }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expectOnOverview(page);
    await expectSignedInAs(page, email);
    await expectNoAccessibilityViolations(page);

    await signOutOfApp(page);
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test('a verification link used a second time says the address is verified already, and offers sign-in', async ({
    page,
  }, testInfo) => {
    const email = `${randomUUID()}@example.test`;
    await page.goto('/sign-up');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    const link = await verificationLinkFor(email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/app\/welcome$/);
    await page.getByRole('link', { name: 'Skip setup' }).click();
    await signOutOfApp(page);

    await page.goto(link);

    await expect(
      page.getByRole('heading', { level: 1, name: 'Your address is verified already' }),
    ).toBeVisible();
    await keepScreenshot(page, 'verify-link-used', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('a visitor is told plainly when the email address or password is wrong', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email address').fill(`${randomUUID()}@example.test`);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    // Next.js keeps an empty route announcer with the alert role, so match by the message.
    await expect(
      page.getByRole('alert').filter({
        hasText: 'That email address and password don’t match. Check them and try again.',
      }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a visitor is told plainly to try again tomorrow when the day’s sign-ups are used up', async ({
    page,
  }, testInfo) => {
    // The real limits are tested against the API (Seam 1); this checks what the page says.
    await page.route('**/v1/auth/sign-up', (route) =>
      route.fulfill({
        status: 429,
        json: {
          code: 'SIGN_UP_LIMIT_REACHED',
          message: 'No more accounts can be made today. Try again tomorrow.',
        },
      }),
    );
    await page.goto('/sign-up');
    await page.getByLabel('Email address').fill(`${randomUUID()}@example.test`);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(
      page.getByRole('alert').filter({ hasText: 'Please try again tomorrow.' }),
    ).toContainText('today’s limit for new accounts');
    await expect(page.getByRole('heading', { name: 'Check your email' })).toHaveCount(0);
    await keepScreenshot(page, 'sign-up-limit-reached', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
  });

  test('a visitor is told when the password is too short, before anything is sent', async ({
    page,
  }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Email address').fill(`${randomUUID()}@example.test`);
    await page.getByLabel('Password').fill('short');
    await page.getByRole('button', { name: 'Sign up' }).click();

    await expect(page.getByText('Use at least 10 characters.')).toBeVisible();
    await expect(page.getByLabel('Password')).toHaveAttribute('aria-invalid', 'true');
  });

  test('a visitor who has not found the verification email asks for it again', async ({ page }) => {
    const email = `${randomUUID()}@example.test`;
    const verifySubject = 'Verify your email address for Omniva';
    await page.goto('/sign-up');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect
      .poll(async () => (await subjectsTo(email)).filter((s) => s === verifySubject))
      .toHaveLength(1);

    // Links made in the same second are the same link, so wait for a new one.
    await page.waitForTimeout(1_100);
    await page.getByRole('button', { name: 'Send it again' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Another link is on its way.' }),
    ).toBeVisible();
    await expect
      .poll(async () => (await subjectsTo(email)).filter((s) => s === verifySubject))
      .toHaveLength(2);
    await expectNoAccessibilityViolations(page);
    await page.goto(await verificationLinkFor(email));
    await expect(page).toHaveURL(/\/app\/welcome$/);
  });

  test('a visitor sent to sign in from a page that needs it is told to sign in to continue', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await expect(page.getByText('Sign in to see what needs you.')).toBeVisible();

    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in$/);

    await expect(page.getByText('Sign in to continue')).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('paste and password managers are allowed on the sign-in and sign-up fields', async ({
    context,
    page,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/sign-up');
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'email');
    await expect(page.getByLabel('Password')).toHaveAttribute('autocomplete', 'new-password');

    await page.evaluate((text) => navigator.clipboard.writeText(text), PASSWORD);
    await page.getByLabel('Password').focus();
    await page.keyboard.press('ControlOrMeta+V');
    await expect(page.getByLabel('Password')).toHaveValue(PASSWORD);

    await page.goto('/sign-in');
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'email');
    await expect(page.getByLabel('Password')).toHaveAttribute('autocomplete', 'current-password');
    await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
    await page.getByLabel('Password').focus();
    await page.keyboard.press('ControlOrMeta+V');
    await expect(page.getByLabel('Password')).toHaveValue(PASSWORD);
  });
});
