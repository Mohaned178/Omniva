import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea, openNewMenu } from './support/area';

test.describe('the built-in Type packs', () => {
  test('a user adds a passport, a subscription and a booking, and finds each where it belongs', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    await openAppLink(page, 'Documents & Files');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Documents & Files');
    await openNewMenu(page);
    await expect(page.getByRole('menuitem', { name: 'Add a passport' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Add a warranty document' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expectNoAccessibilityViolations(page);

    await addInArea(page, 'Add a passport');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a passport');
    await page.getByLabel('Name').fill('My passport');
    await page.getByLabel('Expires on').fill('2031-05-01');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My passport');
    await expect(page.getByText('Passport · Valid')).toBeVisible();

    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Insurer').fill('Acme Mutual');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Insurance policy · Active')).toBeVisible();

    // One record, shown in a second module without a copy.
    await openAppLink(page, 'Finance & Wealth');
    await expect(page.getByRole('link', { name: 'Car insurance' })).toHaveCount(1);
    await openAppLink(page, 'Social & Relationships');
    await expect(page.getByRole('link', { name: 'My passport' })).toHaveCount(1);

    await openAppLink(page, 'Travel & Experiences');
    await addInArea(page, 'Add a booking');
    await page.getByLabel('Name').fill('Flight to Berlin');
    await page.getByLabel('Starts at').fill('2027-03-26');
    await page.getByLabel('Time (optional)').fill('18:00');
    await page.getByLabel('Time zone', { exact: true }).selectOption('Europe/Berlin');
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flight to Berlin');
    await expect(page.getByText('Booking', { exact: true })).toBeVisible();
    await expect(page.getByText(/Mar 26, 2027, 6:00 PM/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a module the app does not show is not found', async ({ page }) => {
    await signUpAndEnterApp(page);

    await page.goto('/app/health');

    await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
  });
});
