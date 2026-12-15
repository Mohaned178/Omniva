import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { keepScreenshot } from './support/screenshot';

const DAYS_FROM_NOW_EXPIRING_SOON = 30;
const DAYS_FROM_NOW_FAR_OFF = 1500;
const DAYS_AGO = 3;

async function addDocument(
  page: Page,
  { link, name, expiresOn }: { link: string; name: string; expiresOn: string },
): Promise<void> {
  await openAppLink(page, 'Documents & Files');
  await addInArea(page, link);
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Expires on').fill(expiresOn);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test.describe('documents', () => {
  test('a user finds documents through smart views and downloads a record’s files as one pack', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addDocument(page, {
      link: 'Add a passport',
      name: 'My passport',
      expiresOn: dayFromToday(DAYS_FROM_NOW_EXPIRING_SOON),
    });
    await expect(page.locator('[data-slot="record-header"] [data-slot="type-art"]')).toBeVisible();
    await keepScreenshot(page, 'record-header-passport', testInfo.project.name);
    await page.getByLabel('Add file').setInputFiles({
      name: 'passport-scan.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(page.getByRole('button', { name: 'Download passport-scan.png' })).toBeVisible();

    const pack = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download all files as a ZIP' }).click();
    expect((await pack).suggestedFilename()).toBe('documents.zip');

    await addDocument(page, {
      link: 'Add a driving licence',
      name: 'Old licence',
      expiresOn: dayFromToday(DAYS_FROM_NOW_FAR_OFF),
    });

    await openAppLink(page, 'Documents & Files');
    const views = page.getByRole('group', { name: 'Smart views' });
    await expect(page.getByRole('link', { name: 'My passport' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Old licence' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await views.getByRole('button', { name: 'Expiring soon' }).click();
    await expect(page.getByRole('link', { name: 'My passport' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Old licence' })).toHaveCount(0);
    await expect(views.getByRole('button', { name: 'Expiring soon' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await views.getByRole('button', { name: 'Recently added' }).click();
    await expect(page.getByRole('link', { name: 'Old licence' })).toBeVisible();

    await views.getByRole('button', { name: 'Without a link' }).click();
    await expect(page.getByRole('link', { name: 'My passport' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});

test.describe('a document saved with an expiry already past', () => {
  test('is Expired at once, without waiting for Omniva’s daily check', async ({ page }) => {
    await signUpAndEnterApp(page);

    await addDocument(page, {
      link: 'Add a driving licence',
      name: 'My driving licence',
      expiresOn: dayFromToday(-DAYS_AGO),
    });

    await expect(page.getByText('Driving licence · Expired')).toBeVisible();
    await expect(page.getByText('Driving licence · Valid')).toHaveCount(0);
  });
});
