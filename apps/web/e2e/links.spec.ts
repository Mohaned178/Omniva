import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

test.describe('links between records', () => {
  test('a user adds a car, confirms that a new policy covers it, and sees the link from both sides', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    // Nothing is asked while there is nothing to connect to.
    await expect(page.getByRole('heading', { name: 'Connect it?' })).toHaveCount(0);
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();

    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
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
    // An Item's page also groups what is linked to it, so these look in the Connected card.
    const linksSection = page.getByRole('region', { name: 'Connected', exact: true });
    const policyLinks = linksSection.getByRole('list').filter({ hasText: 'Family car' });
    await expect(policyLinks.getByRole('listitem')).toHaveText([
      /Family car\s*Assets · covered by this insurance policy/,
    ]);
    await expectNoAccessibilityViolations(page);

    await policyLinks.getByRole('link', { name: 'Family car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    const carLinks = linksSection.getByRole('list').filter({ hasText: 'Car insurance' });
    await expect(carLinks.getByRole('listitem')).toHaveText([
      /Car insurance\s*Subscriptions · covers this vehicle/,
    ]);
    await expectNoAccessibilityViolations(page);

    // Removing a link is a deliberate step: the card shows Remove only once it is asked to.
    await linksSection.getByRole('button', { name: 'Remove a connection' }).click();
    await carLinks.getByRole('button', { name: 'Remove link to Car insurance' }).click();
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();
  });

  test('a user is told when a link they confirmed could not be made', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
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
        hasText: 'A link you ticked could not be made. Use “Connect something” to add it.',
      }),
    ).toBeVisible();
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a user links two records themselves by a named relationship', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Old car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Old car');
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('New car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New car');

    await page.getByRole('button', { name: 'Connect something' }).click();
    await page.getByLabel('This record').selectOption({ label: 'replaces' });
    await page.getByLabel('Record', { exact: true }).selectOption({ label: 'Old car (Vehicle)' });
    await page.getByRole('button', { name: 'Add link' }).click();

    await expect(
      page
        .getByRole('region', { name: 'Connected', exact: true })
        .getByRole('listitem')
        .filter({ hasText: 'Old car' }),
    ).toHaveText(/Old car\s*Assets · replaced by this vehicle/);
    await expectNoAccessibilityViolations(page);
  });
});
