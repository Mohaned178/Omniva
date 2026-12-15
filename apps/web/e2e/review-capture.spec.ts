import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { linkIn } from './support/mail';
import { keepScreenshot } from './support/screenshot';
import { openHints } from './support/capture';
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

  test('Settings, and the page that verifies a sender', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
    const sender = `${randomUUID()}@example.test`;
    await page.getByLabel('Add a sender').fill(sender);
    await page.getByRole('button', { name: 'Add sender' }).click();
    await expect(page.getByRole('status').filter({ hasText: `to ${sender}` })).toBeVisible();
    await keepScreenshot(page, 'settings', testInfo.project.name);

    await page.goto(
      await linkIn(sender, 'Confirm this address for forwarding to Omniva', '/verify-sender'),
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sender verified');
    await keepScreenshot(page, 'verify-sender', testInfo.project.name);
    await page.goto('/verify-sender?token=not-a-link-omniva-sent-at-all');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('That link didn’t work');
    await keepScreenshot(page, 'verify-sender-failed', testInfo.project.name);
  });

  test('Quick add empty, with a file and the hints open, and after saving', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await createRecordViaApi(page, { typeKey: 'vehicle', title: 'Family car', fields: {} });
    await page.goto('/app/capture');
    await expect(page.getByRole('heading', { level: 1, name: 'Quick add' })).toBeVisible();
    await keepScreenshot(page, 'quick-add-empty', testInfo.project.name);

    await page
      .getByLabel('What do you want to remember?')
      .fill('Renewal letter for home insurance came today, check the new price');
    await page.getByLabel('Add a file').setInputFiles({
      name: 'insurance-letter.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('list', { name: 'Added files' })).toContainText('uploaded');
    await openHints(page);
    await keepScreenshot(page, 'quick-add-file', testInfo.project.name);

    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    await keepScreenshot(page, 'quick-add-saved', testInfo.project.name);
  });

  test('the Inbox with captures and a suggestion', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await signUpAndEnterApp(page);
    await createRecordViaApi(page, { typeKey: 'vehicle', title: 'Family car', fields: {} });
    for (const [text, withFile] of [
      ['Garage quote for new brakes', true],
      ['Gym membership 30 a month, renews yearly', false],
      ['Gym membership 30 a month, renews yearly', false],
    ] as const) {
      await page.goto('/app/capture');
      await page.getByLabel('What do you want to remember?').fill(text);
      if (withFile) {
        await page.getByLabel('Add a file').setInputFiles({
          name: 'quote.png',
          mimeType: 'image/png',
          buffer: PNG_BYTES,
        });
        await expect(page.getByRole('list', { name: 'Added files' })).toContainText('quote.png');
      }
      if (withFile) {
        await openHints(page);
        await page.getByLabel('Link to… (optional)').selectOption({ label: 'Family car' });
        await page.getByLabel('Is there a date? (optional)').fill('2027-05-23');
      }
      await page.getByRole('button', { name: 'Add to Inbox' }).click();
      await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    }
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(page.getByText('Is this a duplicate').first()).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await keepScreenshot(page, 'inbox', testInfo.project.name);
  });

  test('the empty Inbox', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Inbox' }).first().click();
    await expect(page.getByRole('heading', { name: 'Your Inbox is clear.' })).toBeVisible();
    // The time zone notice is shown first; the picture is taken with it accepted, as in Figma.
    await expect(page.getByRole('button', { name: /^Use / })).toBeVisible();
    await keepScreenshot(page, 'inbox-empty', testInfo.project.name);
  });

  test('making a custom type and the General area', async ({ page }, testInfo) => {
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

  test('Activity over several days, with an Undo on what Omniva did', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await createRecordViaApi(page, { typeKey: 'vehicle', title: 'Toyota Corolla', fields: {} });
    // Omniva's changes and older days cannot be made in a browser journey, so the API's answer is
    // told what to hold; the page is the real one.
    // Clock times are the viewer's own (the workspace zone is the browser's), as Figma's are.
    const at = (daysAgo: number, time: string): string => {
      const [hours = 0, minutes = 0] = time.split(':').map(Number);
      const day = new Date();
      day.setDate(day.getDate() - daysAgo);
      day.setHours(hours, minutes, 0, 0);
      return day.toISOString();
    };
    await page.route(/\/v1\/workspaces\/[^/]+\/activity$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { entries: Record<string, unknown>[] };
      const real = body.entries[0] ?? {};
      const entry = (
        id: string,
        action: string,
        title: string | null,
        occurredAt: string,
        omniva = false,
      ) => ({
        ...real,
        id,
        action,
        recordId: title === null ? null : `record-${id}`,
        recordTitle: title,
        importBatchId: title === null ? 'batch-1' : null,
        importedCount: title === null ? 12 : null,
        actorUserId: omniva ? null : real['actorUserId'],
        occurredAt,
        automaticChangeId: omniva ? `automatic-${id}` : null,
        isUndoable: omniva,
        isUndone: false,
      });
      body.entries = [
        entry('a', 'rolled_forward', 'Spotify', at(0, '09:12'), true),
        entry('b', 'updated', 'Car insurance', at(0, '08:40')),
        entry('c', 'created', 'Toyota Corolla', at(1, '18:03')),
        entry('d', 'file_attached', 'Passport', at(1, '17:55')),
        entry('e', 'expired', 'Old driving licence', at(3, '00:05'), true),
        entry('f', 'imported', null, at(3, '14:20')),
      ];
      await route.fulfill({ response, json: body });
    });
    await openAppLink(page, 'Activity');
    await expect(page.getByRole('button', { name: /Undo/ })).toHaveCount(2);
    await keepScreenshot(page, 'activity', testInfo.project.name);
  });
});
