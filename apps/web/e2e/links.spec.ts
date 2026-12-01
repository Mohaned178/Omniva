import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

test.describe('links between records', () => {
  test('a user adds a car, confirms that a new policy covers it, and sees the link from both sides', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    // Nothing is asked while there is nothing to connect to.
    await expect(page.getByRole('heading', { name: 'Connect it?' })).toHaveCount(0);
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();

    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Car insurance');
    await expect(page.getByRole('heading', { name: 'Connect it?' })).toBeVisible();
    await expect(page.getByText('Is this insurance for your car?')).toBeVisible();
    await expect(
      page.getByText(/Why Omniva asks: insurance policies often cover a vehicle/),
    ).toBeVisible();
    // Omniva suggests; the user decides, so nothing is ticked beforehand.
    await expect(page.getByRole('checkbox', { name: /Family car/ })).not.toBeChecked();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('checkbox', { name: /Family car/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');
    // An Item's page also groups what is linked to it, so these look in the Links section.
    const linksSection = page.getByRole('region', { name: 'Links', exact: true });
    const policyLinks = linksSection.getByRole('list').filter({ hasText: 'Family car' });
    await expect(policyLinks.getByRole('listitem')).toHaveText([/covers\s*Family car/]);
    await expectNoAccessibilityViolations(page);

    await policyLinks.getByRole('link', { name: 'Family car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    const carLinks = linksSection.getByRole('list').filter({ hasText: 'Car insurance' });
    await expect(carLinks.getByRole('listitem')).toHaveText([/covered by\s*Car insurance/]);
    await expectNoAccessibilityViolations(page);

    await carLinks.getByRole('button', { name: 'Remove link to Car insurance' }).click();
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();
  });

  test('a user is told when a link they confirmed could not be made', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByRole('checkbox', { name: /Family car/ }).check();
    // The record is saved, but the request for the link the user ticked never gets through.
    await page.route('**/v1/workspaces/*/records/*/links', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');
    await expect(
      page.getByRole('alert').filter({
        hasText: 'A link you ticked could not be made. You can add it below.',
      }),
    ).toBeVisible();
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a user links two records themselves by a named relationship', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    await page.getByLabel('Name').fill('Old car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Old car');
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    await page.getByLabel('Name').fill('New car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New car');

    await page.getByLabel('This record').selectOption({ label: 'replaces' });
    await page.getByLabel('Record', { exact: true }).selectOption({ label: 'Old car (Vehicle)' });
    await page.getByRole('button', { name: 'Add link' }).click();

    await expect(
      page
        .getByRole('region', { name: 'Links', exact: true })
        .getByRole('listitem')
        .filter({ hasText: 'Old car' }),
    ).toHaveText(/replaces\s*Old car/);
    await expectNoAccessibilityViolations(page);
  });
});
