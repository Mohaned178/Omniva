import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

test.describe('home and coverage', () => {
  test('a user whose washing machine breaks sees which policy may cover it, and where two policies overlap', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    await page.getByRole('link', { name: 'Home Management' }).click();
    await page.getByRole('link', { name: 'Add a property' }).click();
    await page.getByLabel('Name').fill('Flat');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flat');

    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Home contents policy');
    await page.getByRole('checkbox', { name: /Flat/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home contents policy');

    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add an appliance' }).click();
    await page.getByLabel('Name').fill('Washing machine');
    await page.getByRole('checkbox', { name: /Flat/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Washing machine');

    // Something breaks: the washing machine says what may already cover it, and asks to check.
    const possible = page.getByRole('region', { name: 'Possibly covered' });
    await expect(possible).toContainText(
      'Home contents policy covers Flat, where this is located.',
    );
    await expect(possible).toContainText('Check your policy.');
    await expect(page.getByRole('region', { name: 'Overlapping cover' })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);

    // The user finds the policy from where the machine says it is.
    await possible.getByRole('link', { name: 'Home contents policy' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home contents policy');

    // Two policies that each cover the machine itself are pointed out.
    for (const policy of ['Appliance plan', 'Extended warranty plan']) {
      await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
      await page.getByRole('link', { name: 'Add an insurance policy' }).click();
      await page.getByLabel('Name').fill(policy);
      await page.getByRole('checkbox', { name: /Washing machine/ }).check();
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(policy);
    }
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Washing machine' }).click();

    const overlapping = page.getByRole('region', { name: 'Overlapping cover' });
    await expect(overlapping.getByRole('listitem')).toHaveText([
      'Appliance plan',
      'Extended warranty plan',
    ]);
    await expect(overlapping).toContainText('you may be paying twice');
    await expectNoAccessibilityViolations(page);
  });

  test('a user records the rent of their home as a commitment that costs the property', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Home Management' }).click();
    await page.getByRole('link', { name: 'Add a property' }).click();
    await page.getByLabel('Name').fill('Flat');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flat');

    await page.getByRole('link', { name: 'Home Management' }).click();
    await page.getByRole('link', { name: 'Add rent or a mortgage' }).click();
    await page.getByLabel('Name').fill('Flat rent');
    await expect(
      page.getByText('Is this the rent or mortgage of one of your properties?'),
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /Flat/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flat rent');

    await page.getByRole('link', { name: 'Recurring' }).click();
    await expect(page.getByRole('link', { name: 'Flat rent' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
