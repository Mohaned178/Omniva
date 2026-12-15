import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { dayFromToday } from './support/days';
import { expectNoSidewaysScroll } from './support/layout';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

test.describe('Importing a spreadsheet of subscriptions', () => {
  test('reads prices as written and the cycle, so what is imported counts in Recurring', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await page.getByLabel('Main currency').selectOption('EUR');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();

    await page.goto('/app/import');
    await page.getByLabel('What is in it?').selectOption({ label: 'Subscription' });
    // Spotify has no currency of its own, so it is read in the main currency; Gym's cycle is no
    // word Omniva reads, so its row is skipped and says which part is wrong.
    await page.getByLabel('Spreadsheet file').setInputFiles({
      name: 'subscriptions.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        [
          'Name,Cost,Currency,How often it renews,Renews on',
          `Netflix,11.99,EUR,monthly,${dayFromToday(40)}`,
          `Spotify,2.99,,Monthly,${dayFromToday(70)}`,
          `Gym,30,EUR,fortnightly,${dayFromToday(10)}`,
        ].join('\n'),
      ),
    });
    await page.getByRole('button', { name: 'Check the file' }).click();

    // The cycle column is matched from its heading like the others, and the user may change it.
    await expect(page.getByRole('heading', { name: '2. What each column fills in' })).toBeVisible();
    await expect(page.getByLabel('Column “Cost” fills')).toHaveValue('cost');
    await expect(page.getByLabel('Column “Currency” fills')).toHaveValue('currency');
    await expect(page.getByLabel('Column “How often it renews” fills')).toHaveValue('.cycle');
    await expect(
      page.getByLabel('Column “How often it renews” fills').getByRole('option', {
        name: 'How often it renews',
      }),
    ).toHaveCount(1);
    await expect(page.getByText('2 of 3 rows are ready to import.')).toBeVisible();
    await expect(
      page.getByText('Row 4: How often it renews is not week, month or year'),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'import-prices-and-cycle', testInfo.project.name);

    await page.getByRole('button', { name: 'Import 2 rows' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import done');

    // Both are counted, at the prices as written: 11.99 and 2.99 a month come to 14.98.
    await openAppLink(page, 'Recurring', { exact: true });
    const timeline = page.getByRole('region', { name: 'Renewals' });
    await expect(timeline.getByRole('listitem')).toHaveText([
      /Netflix.*€11\.99 every month/,
      /Spotify.*€2\.99 every month/,
    ]);
    const totals = page.getByRole('region', { name: 'At a glance' });
    await expect(totals).toContainText('€14.98');
    await expect(totals).toContainText('Counting 2 commitments');
    await expectNoAccessibilityViolations(page);

    await timeline.getByRole('link', { name: 'Netflix' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Netflix');
    await expect(page.getByRole('main')).toContainText('€11.99');
    await expectNoAccessibilityViolations(page);
  });
  test('undoes a whole import from Activity, after asking how many records will go', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await page.goto('/app/import');
    await page.getByLabel('What is in it?').selectOption({ label: 'Subscription' });
    await page.getByLabel('Spreadsheet file').setInputFiles({
      name: 'subscriptions.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        ['Name,Cost,Currency', 'Zebrafix,11.99,EUR', 'Quokkaplay,2.99,EUR'].join('\n'),
      ),
    });
    await page.getByRole('button', { name: 'Check the file' }).click();
    await page.getByRole('button', { name: 'Import 2 rows' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import done');

    await page.goto('/app/search?q=zebrafix');
    await expect(page.getByRole('main')).toContainText('Zebrafix');

    await openAppLink(page, 'Activity');
    const imported = page.getByRole('listitem').filter({ hasText: 'Imported from a spreadsheet:' });
    await imported.getByRole('button', { name: /^Undo/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Undo this import?' });
    await expect(dialog).toContainText('2 records');
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'undo-import-dialog', testInfo.project.name);
    await dialog.getByRole('button', { name: 'Undo the import' }).click();

    await expect(imported).toContainText('Undone');
    await expect(imported.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'undo-import-undone', testInfo.project.name);

    await page.goto('/app/search?q=zebrafix');
    await expect(page.getByText('Nothing found for “zebrafix”.')).toBeVisible();
  });
});
