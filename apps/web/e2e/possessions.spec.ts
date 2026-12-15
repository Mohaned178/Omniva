import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { keepScreenshot } from './support/screenshot';

async function startNew(page: Page, add: string): Promise<void> {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, add);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(add);
}

/** Price paid, warranty, service and valuation on the possessions beyond a car (stories 93, 94, 111). */
test.describe('richer possessions in Assets & Possessions', () => {
  test('a user records an appliance’s price, warranty and next service, and is reminded of both', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await startNew(page, 'Add an appliance');

    await page.getByLabel('Name').fill('Washing machine');
    await page.getByLabel('Bought on').fill(dayFromToday(-100));
    await page.getByLabel('Price paid').fill('499.90');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Warranty ends on').fill(dayFromToday(200));
    await page.getByLabel('Next service due').fill(dayFromToday(250));

    // Both dates start with the 30-day reminder, and say why it is suggested.
    for (const remindMe of await page.getByRole('radiogroup', { name: 'Remind me' }).all()) {
      await expect(
        remindMe.getByRole('radio', { name: '30 days before (suggested)' }),
      ).toBeChecked();
    }
    await expect(
      page.getByText('Suggested for appliances: 30 days before. You can change it any time.'),
    ).toHaveCount(2);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'appliance-form', testInfo.project.name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Washing machine');
    await expect(page.getByText('€499.90', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Warranty' })).toContainText(
      'Under warranty until',
    );
    await expect(page.getByText('Next service due')).toBeVisible();

    // The edit form starts with what was saved.
    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByLabel('Price paid')).toHaveValue('499.90');
    await expect(page.getByLabel('Next service due')).toHaveValue(dayFromToday(250));
  });

  test('a user is warned when an appliance’s service is due before it was bought', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNew(page, 'Add an appliance');

    await page.getByLabel('Name').fill('Oven');
    await page.getByLabel('Bought on').fill(dayFromToday(-10));
    await page.getByLabel('Next service due').fill(dayFromToday(-400));
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'look like a typo' })).toContainText(
      'Next service due',
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add an appliance');

    await page.getByLabel('Next service due').fill(dayFromToday(300));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oven');
  });

  test('a user gives a piece of furniture a price and a warranty, and sees its Warranty card', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await startNew(page, 'Add a piece of furniture');

    await page.getByLabel('Name').fill('Corner sofa');
    await page.getByLabel('Room').fill('Living room');
    await page.getByLabel('Price paid').fill('1299');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Warranty ends on').fill(dayFromToday(400));
    await expect(page.getByLabel('Next service due')).toHaveCount(0);
    await expect(
      page
        .getByRole('radiogroup', { name: 'Remind me' })
        .getByRole('radio', { name: '30 days before (suggested)' }),
    ).toBeChecked();
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'furniture-form', testInfo.project.name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corner sofa');
    await expect(page.getByText('€1,299', { exact: true })).toBeVisible();
    const warranty = page.getByRole('region', { name: 'Warranty' });
    await expect(warranty).toContainText(/Under warranty until \d{1,2} [A-Z][a-z]{2} \d{4}/);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'furniture-warranty', testInfo.project.name);
  });

  test('a user adds electronics with a price, and a valuable with the day its next valuation is due', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    await startNew(page, 'Add an electronic device');
    await expect(page.getByLabel('Next service due')).toHaveCount(0);
    await page.getByLabel('Name').fill('Laptop');
    await page.getByLabel('Price paid').fill('1100.50');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Laptop');
    await expect(page.getByText('€1,100.50', { exact: true })).toBeVisible();

    await startNew(page, 'Add a valuable');
    await expect(page.getByLabel('Price paid')).toHaveCount(0);
    await page.getByLabel('Name').fill('Wedding ring');
    await page.getByLabel('Next valuation due').fill(dayFromToday(180));
    await expect(
      page.getByText('Suggested for valuables: 30 days before. You can change it any time.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wedding ring');
    await expect(page.getByText('Next valuation due')).toBeVisible();
  });
});
