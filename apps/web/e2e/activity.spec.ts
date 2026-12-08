import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

test.describe('Activity Timeline', () => {
  test('a user sees what changed in their workspace and, in a record’s history, what it was and became', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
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

    await openAppLink(page, 'Activity');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Activity');
    const entries = page.getByRole('list', { name: 'Activity' }).getByRole('listitem');
    await expect(entries).toHaveText([/Changed Weekend car by you/, /Added Weekend car by you/]);
    await expect(page.getByRole('button', { name: /Undo/ })).toBeHidden();
    await expectNoAccessibilityViolations(page);

    await entries.first().getByRole('link', { name: 'Weekend car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekend car');
  });
});
