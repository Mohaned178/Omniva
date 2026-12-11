import { expect, test, type Page } from '@playwright/test';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

const WEEKS_AHEAD = 4;
const DAYS_PER_WEEK = 7;
const WARRANTY_DAYS_AHEAD = 200;

/** Top and bottom of each block, to compare the gaps with Figma's 28px. */
async function logBlocks(page: Page, device: string, names: Record<string, string>): Promise<void> {
  const rows: string[] = [];
  for (const [name, selector] of Object.entries(names)) {
    const box = await page.locator(selector).first().boundingBox();
    if (box !== null)
      rows.push(`${name} top=${String(box.y)} bottom=${String(box.y + box.height)}`);
  }
  console.log(`[blocks ${device}] ${rows.join(' | ')}`);
}

/**
 * The pictures for the owner's design review (Review D). Skipped unless CAPTURE_REVIEW is set;
 * run with SCREENSHOT_DIR to keep them.
 */
test.describe('review pictures', () => {
  test.skip(process.env['CAPTURE_REVIEW'] === undefined, 'Set CAPTURE_REVIEW to capture');

  test('the record page of a vehicle, like Figma’s Toyota Corolla', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    const carId = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Toyota Corolla',
      fields: {
        registrationNumber: 'AB12 CDE',
        purchasePrice: 2140000,
        currency: 'EUR',
        registrationExpiresOn: dayFromToday(WEEKS_AHEAD * DAYS_PER_WEEK),
        warrantyExpiresOn: dayFromToday(WARRANTY_DAYS_AHEAD),
      },
      tags: ['car', 'family'],
      customFields: [{ label: 'Mileage note', value: '42,000 km' }],
    });
    const taskId = await createRecordViaApi(page, {
      typeKey: 'task',
      title: 'Book the MOT',
      fields: { dueOn: dayFromToday(11) },
    });
    await linkViaApi(page, { from: taskId, to: carId, relationship: 'related_to' });
    await page.goto(`/app/records/${carId}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Toyota Corolla');
    await page.getByLabel('Add file').setInputFiles({
      name: 'registration.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('button', { name: 'Preview registration.png' })).toBeVisible();
    await keepScreenshot(page, 'record-vehicle', testInfo.project.name);
    await logBlocks(page, testInfo.project.name, {
      breadcrumb: 'ol[aria-label="Breadcrumbs"]',
      header: '[data-slot="record-header"]',
      chips: 'ul[aria-label="Jump to"]',
      cards: 'section, [role="region"]',
    });
  });

  test('the new subscription form, then its Extras with tags and a field', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add a subscription');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a subscription');
    await page.getByLabel('Name').fill('Netflix');
    await page.getByLabel('Cost').fill('15.99');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByRole('radio', { name: 'Month' }).click();
    await page.getByLabel('Next renewal').fill(dayFromToday(3));
    await expect(page.getByText(/^Renews in 3 days, on /)).toBeVisible();
    await keepScreenshot(page, 'new-subscription', testInfo.project.name);
    await logBlocks(page, testInfo.project.name, {
      breadcrumb: 'ol',
      title: 'h1',
    });

    for (const tag of ['streaming', 'family']) {
      const input = page.getByLabel('Tags', { exact: true });
      await input.fill(tag);
      await input.press('Enter');
    }
    await page.getByRole('button', { name: 'Add a field' }).click();
    const first = page.getByRole('group', { name: 'Custom field 1' });
    await first.getByLabel('Label').fill('Account email');
    await first.getByLabel('Value').fill('sam@example.com');
    await keepScreenshot(page, 'new-subscription-extras', testInfo.project.name);
  });
  test('the type builder and the General area', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    await page.goto('/app/types/new?area=assets');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Bicycle');
    await page.getByRole('button', { name: 'Add a detail' }).click();
    const detail = page.getByRole('group', { name: 'Detail 1' });
    await detail.getByLabel('Detail name').fill('Bought on');
    await detail.getByLabel('Kind of detail').selectOption('date');
    await detail.getByRole('switch', { name: 'This is an important date' }).click();
    await page.getByRole('button', { name: 'Add a detail' }).click();
    await page
      .getByRole('group', { name: 'Detail 2' })
      .getByLabel('Detail name')
      .fill('Frame size');
    await keepScreenshot(page, 'type-builder', testInfo.project.name);

    await page.getByLabel('Where should it live?').selectOption('general');
    await page.getByRole('button', { name: 'Make this type' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Bicycle');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Commuter bike');
    await page.getByLabel('Bought on').fill('2027-09-01');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Commuter bike');
    await page.goto('/app/general');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('General');
    await keepScreenshot(page, 'area-general', testInfo.project.name);
  });
});
