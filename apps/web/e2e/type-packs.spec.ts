import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

test.describe('the built-in Type packs', () => {
  test('a user adds a passport, a subscription and a booking, and finds each where it belongs', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    await page.getByRole('link', { name: 'Documents & Files' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Documents & Files');
    await expect(page.getByRole('link', { name: 'Add a passport' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add a warranty document' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByRole('link', { name: 'Add a passport' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New passport');
    await page.getByLabel('Name').fill('My passport');
    await page.getByLabel('Expires on').fill('2031-05-01');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My passport');
    await expect(page.getByText('Passport · Valid')).toBeVisible();

    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Insurer').fill('Acme Mutual');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Insurance policy · Active')).toBeVisible();

    // One record, shown in a second module without a copy.
    await page.getByRole('link', { name: 'Finance & Wealth' }).click();
    await expect(page.getByRole('link', { name: 'Car insurance' })).toHaveCount(1);
    await page.getByRole('link', { name: 'Social & Relationships' }).click();
    await expect(page.getByRole('link', { name: 'My passport' })).toHaveCount(1);

    await page.getByRole('link', { name: 'Travel & Experiences' }).click();
    await page.getByRole('link', { name: 'Add a booking' }).click();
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

    await expect(page.getByText('This page could not be found')).toBeVisible();
  });
});
