import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

test.describe('Activity Timeline', () => {
  test('a user sees what changed in their workspace and, in a record’s history, what it was and became', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    await page.getByLabel('Name').fill('Family car');
    await page.getByLabel('Model').fill('Corolla');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Name').fill('Weekend car');
    await page.getByLabel('Model').fill('Yaris');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekend car');

    const history = page.getByRole('list', { name: 'History' });
    await expect(history).toContainText('Name: Family car → Weekend car');
    await expect(history).toContainText('Model: Corolla → Yaris');

    await page.getByRole('navigation').getByRole('link', { name: 'Activity' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Activity');
    const entries = page.getByRole('list', { name: 'Activity' }).getByRole('listitem');
    await expect(entries).toHaveText([/Changed Weekend car by you/, /Added Weekend car by you/]);
    await expect(page.getByRole('button', { name: /Undo/ })).toBeHidden();
    await expectNoAccessibilityViolations(page);

    await entries.first().getByRole('link', { name: 'Weekend car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekend car');
  });
});
