import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

/** Set SCREENSHOT_DIR to keep a picture of the screen, named for the device it ran on. */
async function keepScreenshot(page: Page, name: string, device: string): Promise<void> {
  const dir = process.env['SCREENSHOT_DIR'];
  if (dir !== undefined)
    await page.screenshot({ path: `${dir}/${name}-${device}.png`, fullPage: true });
}

async function expectLostPage(page: Page, path: string, shot?: string): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We can’t find that page');
  await expect(page.getByText('Your records are safe.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Overview' })).toHaveAttribute('href', '/app');
  await expect(page.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/');
  // The art is decoration: hidden from screen readers.
  const art = page.locator('main svg');
  await expect(art.first()).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('img')).toHaveCount(0);
  await expectNoAccessibilityViolations(page);
  if (shot !== undefined) await keepScreenshot(page, '404', shot);
}

test.describe('States, 404 page and skip link', () => {
  test('an unknown address shows a calm 404 page, inside the app and on the public site', async ({
    page,
  }, testInfo) => {
    await expectLostPage(page, '/app/no-such-page/at-all', testInfo.project.name);
    await expectLostPage(page, '/no-such-page');
    await page.getByRole('link', { name: 'Home page' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('the app frame starts with a Skip to content link that moves to the main area', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const skip = page.getByRole('link', { name: 'Skip to content' });
    // First in the page's focus order, so the first Tab on a fresh page lands on it.
    const firstFocusable = page.locator('a[href], button, input, select, textarea').first();
    await expect(firstFocusable).toHaveText('Skip to content');
    await skip.focus();
    await expect(skip).toBeVisible();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#content$/);
    await expect(page.locator('main#content')).toBeFocused();
    await expectNoAccessibilityViolations(page);
  });

  test('a fresh Inbox teaches what goes there and offers one action', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Inbox' }).click();
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Your Inbox is clear.' })).toBeVisible();
    await expect(
      main.getByText(
        'Everything you captured has been sorted. Add a photo, a file or a note any time and sort it later.',
      ),
    ).toBeVisible();
    await expect(main.locator('svg[aria-hidden="true"]').first()).toBeVisible();
    await expect(main.getByRole('img')).toHaveCount(0);
    await keepScreenshot(page, 'inbox-empty', testInfo.project.name);
    const action = main.getByRole('link', { name: 'Quick add' });
    await expect(action).toHaveCount(1);
    await action.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quick add');
  });

  test('the Inbox empty state has no accessibility violations', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Inbox' }).click();
    await expect(page.getByRole('heading', { name: 'Your Inbox is clear.' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
