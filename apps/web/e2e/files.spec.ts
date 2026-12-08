import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * The industry's harmless test file that every antivirus engine reports as malware, built from
 * pieces so that no source file holds it whole.
 */
function eicarTestFile(): Buffer {
  return Buffer.from(
    ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', '$H+H*'].join(''),
  );
}

async function addFamilyCar(page: Page): Promise<void> {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await page.getByLabel('Name').fill('Family car');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
}

test.describe('files on a record', () => {
  test('a user attaches a picture, previews it and downloads it, and is told when a file is rejected', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addFamilyCar(page);
    await expect(page.getByText('No files yet.')).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByLabel('Add a file').setInputFiles({
      name: 'registration.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });

    const files = page.getByRole('list', { name: 'Files on this record' });
    await expect(files.getByText('registration.png')).toBeVisible();
    // The file can be opened only once the scan has let it through.
    await expect(page.getByRole('button', { name: 'Preview registration.png' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'History' })).toContainText('File attached by you');

    await page.getByRole('button', { name: 'Preview registration.png' }).click();
    const preview = page.getByRole('img', { name: 'Preview of registration.png' });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(1);
    await expectNoAccessibilityViolations(page);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download registration.png' }).click();
    expect((await download).suggestedFilename()).toBe('registration.png');

    await page.getByLabel('Add a file').setInputFiles({
      name: 'invoice.pdf',
      mimeType: 'application/pdf',
      buffer: eicarTestFile(),
    });

    await expect(
      files.getByText('Rejected: malware was found, so this file was deleted.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download invoice.pdf' })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
  });
});
