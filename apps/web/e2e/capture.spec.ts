import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink, openQuickAdd } from './support/app-nav';
import { addInArea } from './support/area';
import { openHints } from './support/capture';
import { keepScreenshot } from './support/screenshot';

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

const PHONE_MAX_WIDTH = 500;

test.describe('capture and the Inbox on a phone', () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? Infinity) > PHONE_MAX_WIDTH,
    'These journeys are the phone-viewport ones (spec, Seam 3)',
  );

  test('a user captures a note and a camera photo with hints, sees them wait in the Inbox, and sorts them into a record', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    await openQuickAdd(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quick add');
    // The photo input opens the phone's camera.
    await expect(page.getByLabel('Take a photo')).toHaveAttribute('capture', 'environment');
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Write something or add a photo or file first.')).toBeVisible();

    await page.getByLabel('What do you want to remember?').fill('Garage quote for new brakes');
    await page.getByLabel('Take a photo').setInputFiles({
      name: 'quote.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('list', { name: 'Added files' })).toContainText('quote.png');
    await openHints(page);
    await page.getByLabel('Link to… (optional)').selectOption({ label: 'Family car' });
    await page.getByLabel('Is there a date? (optional)').fill('2027-05-23');
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();

    // It fits the phone: nothing makes the page scroll sideways.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const waiting = page.getByRole('list', { name: 'Captures waiting to be sorted' });
    const capture = waiting
      .getByRole('listitem')
      .filter({ hasText: 'Garage quote for new brakes' });
    await expect(capture).toContainText('quote.png');
    await expect(capture).toContainText('Likely for: Family car');
    await expect(capture).toContainText('Likely date: 23 May 2027');
    // Each file has its type tag, as in Quick add.
    await expect(
      capture
        .getByRole('list', { name: 'Files in this capture' })
        .getByText('PNG', { exact: true }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);

    // A capture is not a record, so no module lists it.
    await openAppLink(page, 'Subscriptions & Services');
    await expect(page.getByText('Garage quote for new brakes')).toHaveCount(0);
    await page.getByRole('link', { name: 'Inbox' }).click();

    await capture.getByLabel('Sort into').selectOption({ label: 'Insurance policy' });
    await capture.getByRole('link', { name: 'Sort' }).click();
    await expect(page.getByLabel('Name')).toHaveValue('Garage quote for new brakes');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Garage quote for new brakes');
    await expect(page.getByRole('list', { name: 'Files on this record' })).toContainText(
      'quote.png',
    );
    await expect(page.getByRole('list').filter({ hasText: 'Family car' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByRole('link', { name: 'Inbox' }).click();
    await expect(page.getByText('Your Inbox is clear.')).toBeVisible();
  });

  test('the app can be added to the home screen and opens on Quick add', async ({
    request,
    page,
  }) => {
    const response = await request.get('/manifest.webmanifest');
    const manifest = (await response.json()) as {
      name: string;
      display: string;
      start_url: string;
      background_color: string;
      theme_color: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };

    expect(manifest).toMatchObject({
      name: 'Omniva',
      display: 'standalone',
      start_url: '/app/capture',
      background_color: '#F5EFE3',
      theme_color: '#F5EFE3',
    });
    expect(manifest.icons).toContainEqual(
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    );
    expect(manifest.icons.map(({ sizes }) => sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    for (const { src } of manifest.icons) {
      expect((await request.get(src)).ok()).toBe(true);
    }
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect(page.locator('link[rel="icon"]')).not.toHaveCount(0);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  });
});

const TABLET_MIN_WIDTH = 768;

test.describe('Quick add on every size', () => {
  test('the hints fold is closed until it is opened, by keyboard too', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quick add');

    await expect(page.getByLabel('Link to… (optional)')).toBeHidden();
    await expect(page.getByLabel('Is there a date? (optional)')).toBeHidden();

    await page.locator('summary', { hasText: 'Add a hint' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Link to… (optional)')).toBeVisible();
    await expect(page.getByLabel('Is there a date? (optional)')).toBeVisible();
    await expect(
      page.getByText('Only a note for when you sort it. It sets no reminder.'),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a file shows its name, size and that it is uploaded, and the saved line follows a save', async ({
    page,
    viewport,
  }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    await expect(page.getByText('Added to your Inbox.')).toHaveCount(0);

    // "On your phone" is for a computer or tablet: on the phone itself it makes no sense.
    const phoneCard = page.getByRole('heading', { name: 'On your phone' });
    if ((viewport?.width ?? 0) >= TABLET_MIN_WIDTH) await expect(phoneCard).toBeVisible();
    else await expect(phoneCard).toBeHidden();

    // Hold the upload so its announcement can be seen.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/v1/workspaces/*/files?*', async (route) => {
      await held;
      await route.continue();
    });
    await page.getByLabel('Add a file').setInputFiles({
      name: 'letter.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('status').filter({ hasText: 'Uploading…' })).toBeAttached();
    release();
    const files = page.getByRole('list', { name: 'Added files' });
    await expect(files).toContainText('letter.png');
    await expect(files).toContainText('1 KB · uploaded');
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    const saved = page.getByRole('status').filter({ hasText: 'Added to your Inbox.' });
    await expect(saved).toBeVisible();
    await expect(saved.getByRole('link', { name: 'Open the Inbox' })).toBeVisible();
    await expect(files).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
  });

  test('a date typed in the text is offered, and only a press on "Use this date" puts it in the date field', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    await expect(page.getByRole('status').filter({ hasText: 'Looks like a date' })).toHaveCount(0);

    await page.getByLabel('What do you want to remember?').fill('Broadband renews 14 Dec 2027');
    const offer = page.getByRole('status').filter({ hasText: 'Looks like a date: 14 Dec 2027' });
    await expect(offer).toBeVisible();
    // The live line holds only the words; the buttons sit beside it, so they are not read out with it.
    await expect(offer.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use this date' })).toBeVisible();
    // Nothing is set by itself: the hints fold stays shut and its date empty until it is pressed.
    await expect(page.getByLabel('Is there a date? (optional)')).toBeHidden();
    await expect(page.getByLabel('Is there a date? (optional)')).toHaveValue('');
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'quick-add-date-offer', testInfo.project.name);

    await page.getByRole('button', { name: 'Use this date' }).click();
    await expect(offer).toHaveCount(0);
    const dateField = page.getByLabel('Is there a date? (optional)');
    await expect(dateField).toBeVisible();
    await expect(dateField).toHaveValue('2027-12-14');
    await expect(dateField).toBeFocused();
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const capture = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'Broadband renews 14 Dec 2027' });
    await expect(capture).toContainText('Likely date: 14 Dec 2027');
  });

  test('"Not this" sends the offer away and the capture is saved without a date', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    const text = page.getByLabel('What do you want to remember?');
    await text.fill('Gym fees go up 3 Jan 2028');
    const offer = page.getByRole('status').filter({ hasText: 'Looks like a date: 3 Jan 2028' });
    await page.getByRole('button', { name: 'Not this' }).click();
    await expect(offer).toHaveCount(0);
    await expect(text).toBeFocused();

    // It stays away while the text still holds that date, and a different date is offered.
    await text.fill('Gym fees go up 3 Jan 2028, I think');
    await expect(page.getByRole('status').filter({ hasText: 'Looks like a date' })).toHaveCount(0);
    await text.fill('Gym fees go up 4 Jan 2028');
    await expect(
      page.getByRole('status').filter({ hasText: 'Looks like a date: 4 Jan 2028' }),
    ).toBeVisible();
    // Once the text has held a different date, the first one is a fresh offer again.
    await text.fill('Gym fees go up 3 Jan 2028');
    await page.getByRole('button', { name: 'Not this' }).click();
    await expect(offer).toHaveCount(0);

    await openHints(page);
    await expect(page.getByLabel('Is there a date? (optional)')).toHaveValue('');
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const capture = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'Gym fees go up 3 Jan 2028' });
    await expect(capture).toBeVisible();
    await expect(capture).not.toContainText('Likely date');
  });

  test('saving without pressing the offer saves no date, and the next capture starts clean', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    await page.getByLabel('What do you want to remember?').fill('Passport expires 9 Mar 2031');
    await expect(
      page.getByRole('status').filter({ hasText: 'Looks like a date: 9 Mar 2031' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Looks like a date' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const capture = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'Passport expires 9 Mar 2031' });
    await expect(capture).toBeVisible();
    await expect(capture).not.toContainText('Likely date');
  });

  test('a date the user chose wins: no offer while the date field holds one', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    const text = page.getByLabel('What do you want to remember?');
    const offers = page.getByRole('status').filter({ hasText: 'Looks like a date' });

    // The date first, then the text.
    await openHints(page);
    const dateField = page.getByLabel('Is there a date? (optional)');
    await dateField.fill('2027-05-23');
    await text.fill('Renews 14 Dec 2027');
    await expect(offers).toHaveCount(0);

    // Emptying the field lets the text offer its date again, and filling it takes the offer back.
    await dateField.fill('');
    await expect(offers).toContainText('14 Dec 2027');
    await dateField.fill('2027-06-01');
    await expect(offers).toHaveCount(0);

    // The text first, then the date.
    await dateField.fill('');
    await text.fill('Visa runs out 1 Feb 2028');
    await expect(offers).toContainText('1 Feb 2028');
    await dateField.fill('2027-05-23');
    await expect(offers).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
  });

  test('the photo button comes before the text box on a phone, after it elsewhere', async ({
    page,
    viewport,
  }) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    const photo = await page.locator('label', { hasText: 'Take a photo' }).boundingBox();
    const text = await page.getByLabel('What do you want to remember?').boundingBox();
    if (photo === null || text === null) throw new Error('Quick add did not show its fields');
    if ((viewport?.width ?? 0) <= PHONE_MAX_WIDTH) expect(photo.y).toBeLessThan(text.y);
    else expect(photo.y).toBeGreaterThan(text.y);
  });
});
