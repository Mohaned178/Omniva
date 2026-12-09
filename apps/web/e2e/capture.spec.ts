import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink, openQuickAdd } from './support/app-nav';
import { addInArea } from './support/area';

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
    await expect(capture).toContainText('Likely date: May 23, 2027');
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
