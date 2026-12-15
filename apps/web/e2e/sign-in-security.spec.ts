import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { AuthenticatorApp } from './support/authenticator-app';
import { linkIn, subjectsTo } from './support/mail';
import { PASSWORD, signUpAndEnterApp } from './support/session';
import { openAppLink, signOutOfApp } from './support/app-nav';
import { keepScreenshot } from './support/screenshot';

const NEW_PASSWORD = 'a brand new and longer passphrase';

async function signOut(page: Page): Promise<void> {
  await signOutOfApp(page);
  await expect(page).toHaveURL(/\/sign-in$/);
}

async function givePassword(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test.describe('Sign-in security', () => {
  test('a user turns on two-factor sign-in from Settings, then signs in with their authenticator app', async ({
    context,
    page,
  }) => {
    const email = await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    const security = page.getByRole('region', { name: 'Sign-in and security' });
    await expect(security.getByText('Off. Turn it on')).toBeVisible();

    await security.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
    const proof = security.getByRole('form', { name: 'Turn on two-factor sign-in' });
    await proof.getByLabel('Current password').fill(PASSWORD);
    await proof.getByRole('button', { name: 'Continue' }).click();

    const setupLink = security.getByRole('link', { name: 'Open in your authenticator app' });
    const app = new AuthenticatorApp((await setupLink.getAttribute('href')) ?? '');
    await expect(security.getByRole('group', { name: 'Your recovery codes' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await security.getByLabel('Code from your app').fill(app.code());
    await security.getByRole('button', { name: 'Turn on', exact: true }).click();

    await expect(security.getByText('You have 10 recovery codes left.')).toBeVisible();
    const log = security.getByRole('list', { name: 'Security log' });
    await expect(log).toContainText('Two-factor sign-in turned on');
    await expect
      .poll(() => subjectsTo(email))
      .toContain('Two-factor sign-in is on for your Omniva account');
    await expectNoAccessibilityViolations(page);

    await signOut(page);
    await givePassword(page, email, PASSWORD);
    await expect(page.getByRole('heading', { name: 'Confirm it’s you' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    // The code is pasted as an authenticator app shows it, in two groups of three.
    const code = app.code();
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(
      (text) => navigator.clipboard.writeText(text),
      `${code.slice(0, 3)} ${code.slice(3)}`,
    );
    await page.getByLabel('Code from your app').focus();
    await page.keyboard.press('ControlOrMeta+V');
    await expect(page.getByLabel('Code from your app')).toHaveValue(code);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test('a user who forgot their password resets it from an emailed link, then signs in with the new one', async ({
    page,
  }, testInfo) => {
    const email = await signUpAndEnterApp(page);
    await signOut(page);

    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText('Can’t find it? Check your spam folder.')).toBeVisible();
    await keepScreenshot(page, 'forgot-password-sent', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    await page.goto(await linkIn(email, 'Reset your Omniva password', '/reset-password'));
    await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('New password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Save the new password' }).click();
    await expect(page.getByRole('heading', { name: 'Your password is changed' })).toBeVisible();
    await expect.poll(() => subjectsTo(email)).toContain('Your Omniva password was reset');

    await page.getByRole('link', { name: 'Sign in' }).click();
    await givePassword(page, email, PASSWORD);
    await expect(page.getByRole('alert').filter({ hasText: 'don’t match' })).toBeVisible();
    await givePassword(page, email, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/app$/);
  });

  test('a signed-in browser is sent to sign in at its next navigation after the password is reset in another', async ({
    browser,
    page,
  }, testInfo) => {
    const { baseURL } = testInfo.project.use;
    const email = await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await expect(page.getByRole('region', { name: 'Sign-in and security' })).toBeVisible();

    // Another browser, with no session, resets the password from the emailed link.
    const elsewhere = await browser.newContext(baseURL === undefined ? {} : { baseURL });
    const resetter = await elsewhere.newPage();
    await resetter.goto('/forgot-password');
    await resetter.getByLabel('Email address').fill(email);
    await resetter.getByRole('button', { name: 'Send the link' }).click();
    await expect(resetter.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await resetter.goto(await linkIn(email, 'Reset your Omniva password', '/reset-password'));
    await resetter.getByLabel('New password').fill(NEW_PASSWORD);
    await resetter.getByRole('button', { name: 'Save the new password' }).click();
    await expect(resetter.getByRole('heading', { name: 'Your password is changed' })).toBeVisible();
    await elsewhere.close();

    // No reload: the open tab moves on by its own navigation.
    await openAppLink(page, 'Overview');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
