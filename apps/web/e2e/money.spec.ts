import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

test.describe('money', () => {
  test('a user records a cost in their own currency and sees what their car has cost, and what it includes', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    await openAppLink(page, 'Finance & Wealth');
    await addInArea(page, 'Add a cost');
    await page.getByLabel('Name').fill('New brakes');
    // An amount is written as a person writes it, in the currency's major units.
    await page.getByLabel('Amount').fill('489.50');
    await page.getByLabel('Currency').fill('eur');
    await expect(page.getByRole('heading', { name: 'Connect it?' })).toBeVisible();
    await page.getByRole('checkbox', { name: /Family car/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New brakes');
    await expect(page.getByText('€489.50')).toBeVisible();

    await page.getByRole('link', { name: 'Family car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    const cost = page.getByRole('region', { name: 'What it has cost' });
    // No main currency is chosen yet, so Omniva converts nothing and says so.
    await expect(cost).toContainText('Choose a main currency in Settings');
    await expect(cost).toContainText('€489.50');
    await expect(cost).toContainText('Counts New brakes');
    // What the total is made of is kept, behind "How this is worked out".
    await expect(cost.getByRole('listitem')).toHaveCount(0);
    await cost.getByText('How this is worked out').click();
    await expect(cost.getByRole('listitem')).toHaveText(['New brakes']);
    await expectNoAccessibilityViolations(page);

    await openAppLink(page, 'Settings');
    await page.getByLabel('Main currency').selectOption('EUR');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();

    await openAppLink(page, 'Assets & Possessions');
    await page.getByRole('link', { name: 'Family car' }).click();
    const total = page.getByRole('region', { name: 'What it has cost' });
    await expect(total).toContainText('€489.50');
    await expect(total).not.toContainText('Choose a main currency in Settings');
  });

  test('a user cannot enter a fraction of a minor unit', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Finance & Wealth');
    await addInArea(page, 'Add a cost');
    await page.getByLabel('Name').fill('Half a cent');
    await page.getByLabel('Amount').fill('1.005');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByText(/Enter an amount such as 12.50/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
