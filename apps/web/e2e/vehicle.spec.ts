import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { pngOf } from './support/png';
import { keepScreenshot } from './support/screenshot';

/** A stand-in photo of a car: sky, road and a red body, wider than the header's square tile. */
const CAR_PHOTO_WIDTH = 120;
const CAR_PHOTO = pngOf(CAR_PHOTO_WIDTH, 80, (x, y) => {
  if (y > 54) return [86, 84, 80];
  const isBody = x > 22 && x < 98 && y > 34 && y <= 54;
  const isCabin = x > 40 && x < 80 && y > 22 && y <= 34;
  if (isBody || isCabin) return [196, 60, 52];
  return [150 + y, 200 + Math.floor(y / 3), 230];
});

/** The record page's history, as the user reads it. */
function historyOf(page: Page) {
  return page.getByRole('list', { name: 'History' }).getByRole('listitem');
}

test.describe('a vehicle in Assets & Possessions', () => {
  test('a user adds their car, finds it in Assets, edits it and archives it', async ({ page }) => {
    await signUpAndEnterApp(page);

    await openAppLink(page, 'Assets & Possessions');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Assets & Possessions');
    await expect(page.getByText('Nothing here yet.')).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await addInArea(page, 'Add a vehicle');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a vehicle');
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('Name').fill('Family car');
    await page.getByLabel('Make').fill('Toyota');
    await page.getByLabel('Model').fill('Corolla');
    await page.getByLabel('Year').fill('2019');
    await page.getByLabel('Registration expires').fill('2027-06-30');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByText('Vehicle · Owned')).toBeVisible();
    await expect(page.getByText('Corolla')).toBeVisible();
    await expect(page.getByText('30 Jun 2027')).toBeVisible();
    await expect(historyOf(page)).toHaveText([/Created by you/]);
    await expectNoAccessibilityViolations(page);

    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByLabel('Model')).toHaveValue('Corolla');
    await page.getByLabel('Model').fill('Yaris');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Yaris', { exact: true })).toBeVisible();
    await expect(historyOf(page)).toHaveText([/Edited by you/, /Created by you/]);

    await openAppLink(page, 'Assets & Possessions');
    await expect(page.getByRole('link', { name: 'Family car' })).toBeVisible();
    await page.getByRole('link', { name: 'Family car' }).click();

    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    // The pill's icon backs up its word and stays out of the accessibility tree.
    const archivedPill = page.locator('[data-slot="status-pill"]', { hasText: 'Archived' });
    await expect(archivedPill.locator('svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(historyOf(page)).toHaveText([/Archived by you/, /Edited/, /Created/]);
    await expectNoAccessibilityViolations(page);

    await openAppLink(page, 'Assets & Possessions');
    await expect(page.getByText('Nothing here yet.')).toBeVisible();
    await page.getByRole('link', { name: 'Show archived' }).click();
    await expect(page.getByRole('link', { name: 'Family car' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a user shows one of their car’s photos as its header picture, changes it and takes it away', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    const header = page.locator('[data-slot="record-header"]');
    const tile = header.locator('[data-slot="record-tile"]');
    const art = header.locator('[data-slot="type-art"]');
    const cover = header.locator('[data-slot="record-cover"]');
    // Until a picture is chosen the header shows the drawing for its Type, not a letter.
    await expect(art).toHaveCount(1);
    await expect(art).toHaveAttribute('aria-hidden', 'true');
    await expect(art).not.toHaveAttribute('role', /./);
    await expect(tile).toHaveText('');
    await expect(cover).toHaveCount(0);
    await keepScreenshot(page, 'record-header-vehicle', testInfo.project.name);

    await page.getByLabel('Add file').setInputFiles({
      name: 'front.png',
      mimeType: 'image/png',
      buffer: CAR_PHOTO,
    });
    const files = page.getByRole('list', { name: 'Files on this record' });
    const front = files.getByRole('listitem').filter({ hasText: 'front.png' });
    await expect(front.getByText('scanned, safe')).toBeVisible();
    // The page takes one file at a time.
    await expect(page.getByText('Uploading…')).toBeHidden();
    await page.getByLabel('Add file').setInputFiles({
      name: 'registration.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'),
    });
    await expect(files.getByRole('listitem').filter({ hasText: 'registration.pdf' })).toContainText(
      'scanned, safe',
    );
    // Only an image can be the header picture.
    await expect(page.getByRole('button', { name: /^Use as header picture/ })).toHaveCount(1);

    await front.getByRole('button', { name: 'Use as header picture: front.png' }).click();

    await expect(cover).toBeVisible();
    await expect
      .poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(CAR_PHOTO_WIDTH);
    // The picture takes the tile's place and size, cropped to fill it.
    await expect(cover).toHaveAttribute('alt', '');
    await expect(cover).toHaveCSS('object-fit', 'cover');
    const [tileBox, coverBox] = [await tile.boundingBox(), await cover.boundingBox()];
    expect(coverBox).toEqual(tileBox);
    expect(tileBox?.width).toBe(tileBox?.height);
    expect([56, 72]).toContain(tileBox?.width);
    await expect(
      front.getByRole('button', { name: 'Remove header picture: front.png' }),
    ).toBeVisible();
    await expect(page.getByRole('list', { name: 'History' })).toContainText(
      'Header picture: nothing → a photo',
    );
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'record-header-picture', testInfo.project.name);

    await page.reload();
    await expect(cover).toBeVisible();
    await expect
      .poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(CAR_PHOTO_WIDTH);

    await front.getByRole('button', { name: 'Remove header picture: front.png' }).click();

    await expect(cover).toHaveCount(0);
    await expect(art).toBeVisible();
    await expect(tile).toHaveText('');
    // Removing it only restores the drawing: the file stays attached.
    await expect(front.getByText('front.png')).toBeVisible();
    await expect(
      front.getByRole('button', { name: 'Use as header picture: front.png' }),
    ).toBeVisible();
    await expect(page.getByRole('list', { name: 'History' })).toContainText(
      'Header picture: a photo → nothing',
    );
    await expectNoAccessibilityViolations(page);
  });

  test('a car shows what it has cost so far, with its price, and what is expected, side by side', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await page.getByLabel('Main currency').selectOption('EUR');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
    const carId = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Family car',
      fields: { purchasePrice: 1850000, currency: 'EUR' },
    });
    const loanId = await createRecordViaApi(page, {
      typeKey: 'loan',
      title: 'Car loan',
      fields: {
        lender: 'City Bank',
        amount: 1500000,
        monthlyPayment: 40000,
        currency: 'EUR',
        startedOn: dayFromToday(-30),
        nextPaymentOn: dayFromToday(10),
        endsOn: dayFromToday(400),
      },
      recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
    });
    await linkViaApi(page, { from: loanId, to: carId, relationship: 'costs' });
    await page.goto(`/app/records/${carId}`);

    const costs = page.getByRole('region', { name: 'Costs', exact: true });
    const soFar = costs.getByRole('region', { name: 'So far' });
    await expect(soFar).toContainText('€18,500');
    await expect(soFar).toContainText('Counts Purchase price');
    // The loan's payments are expected, never part of what it has cost so far.
    await expect(soFar).not.toContainText('Car loan');
    const expected = costs.getByRole('region', { name: 'Expected' });
    await expect(expected).toContainText('Counts Car loan');
    await expect(expected).toContainText(/Expected payments are those from .* up to /);
    await expect(costs).not.toContainText(/\bpaid\b(?!\.)/);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'vehicle-costs', testInfo.project.name);
  });

  test('a user is told plainly when a field holds something it cannot', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');

    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByText('Give it a name.')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });
});
