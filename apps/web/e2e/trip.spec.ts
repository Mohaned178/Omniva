import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

const TRIP_STARTS_IN_DAYS = 60;
const TRIP_LASTS_DAYS = 7;
const PASSPORT_EXPIRES_IN_DAYS = 1500;
const SUGGESTION_TIMEOUT_MS = 30_000;

/** A day this many days from today, as a date field takes it. */
function dayFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

async function addRecord(page: Page, module: string, link: string, name: string): Promise<void> {
  await openAppLink(page, module);
  await addInArea(page, link);
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test.describe('a light trip', () => {
  // The suggestion comes from the worker, so the journey waits for it.
  test.setTimeout(120_000);

  test('a user turns a forwarded booking into a trip, keeps its bookings and documents together, and sees what to check before going', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);

    // A booking confirmation is captured, with its ticket.
    await page.goto('/app/capture');
    await page
      .getByLabel('What do you want to remember?')
      .fill('Your flight booking confirmation. Departure Lisbon 07:45.');
    await page.getByLabel('Add a file').setInputFiles({
      name: 'ticket.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('list', { name: 'Added files' })).toContainText('ticket.png');
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();

    // Omniva asks whether to start a trip, once the worker has looked; nothing is made unasked.
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
    const capture = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'flight booking confirmation' });
    await expect(async () => {
      await page.reload();
      await expect(capture.getByText('Create a trip?')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: SUGGESTION_TIMEOUT_MS });
    await expect(capture).toContainText('Why Omniva asks');
    await expectNoAccessibilityViolations(page);
    await openAppLink(page, 'Travel & Experiences');
    await expect(page.getByRole('link', { name: 'New trip' })).toHaveCount(0);

    // Confirming makes the trip, which the booking now likely belongs with.
    await page.getByRole('link', { name: 'Inbox' }).click();
    await capture.getByRole('button', { name: 'Create a trip' }).click();
    await expect(capture).toContainText('Likely for: New trip');
    await expect(capture.getByText('Create a trip?')).toHaveCount(0);

    // Sorted as a booking, it is part of the trip, and its ticket goes with it.
    await capture.getByLabel('Sort into').selectOption({ label: 'Booking' });
    await capture.getByRole('link', { name: 'Sort' }).click();
    await page.getByLabel('Name').fill('Flight to Lisbon');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Flight to Lisbon');
    await expect(page.getByRole('list', { name: 'Files on this record' })).toContainText(
      'ticket.png',
    );
    const links = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(links).toContainText(/New trip\s*Travel · includes this/);

    // The trip is given its dates and a destination.
    await links.getByRole('link', { name: 'New trip' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New trip');
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Name').fill('Lisbon');
    await page.getByLabel('Destination').fill('Portugal');
    await page.getByLabel('Starts on').fill(dayFromNow(TRIP_STARTS_IN_DAYS));
    await page.getByLabel('Ends on').fill(dayFromNow(TRIP_STARTS_IN_DAYS + TRIP_LASTS_DAYS));
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lisbon');

    const checks = page.getByRole('region', { name: 'Before you go' });
    await expect(checks).toContainText('This trip is upcoming.');
    await expect(checks).toContainText('Link the people travelling');
    // Omniva never states entry requirements; it asks the user to check them.
    await expect(checks).toContainText(
      'Check the official requirements for Portugal before you travel.',
    );

    // Ana travels, with a passport that lasts.
    await addRecord(page, 'Social & Relationships', 'Add a person', 'Ana');
    await openAppLink(page, 'Documents & Files');
    await addInArea(page, 'Add a passport');
    await page.getByLabel('Name').fill('Ana passport');
    await page.getByLabel('Expires on').fill(dayFromNow(PASSPORT_EXPIRES_IN_DAYS));
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana passport');
    await page.getByLabel('Whose is it?').selectOption({ label: 'Ana' });
    await expect(
      page.getByRole('region', { name: 'Holder' }).getByRole('link', { name: 'Ana' }),
    ).toBeVisible();

    await openAppLink(page, 'Travel & Experiences');
    await page.getByRole('link', { name: /^Lisbon/ }).click();
    await page.getByRole('button', { name: 'Connect something' }).click();
    await page.getByLabel('This record').selectOption({ label: 'involves' });
    await page.getByLabel('Record', { exact: true }).selectOption({ label: 'Ana (Person)' });
    await page.getByRole('button', { name: 'Add link' }).click();

    const traveller = checks.getByRole('list', { name: 'Travellers' }).getByRole('listitem');
    await expect(traveller).toContainText('Ana passport is valid through');
    await expect(traveller).toContainText('No travel insurance found.');
    await expectNoAccessibilityViolations(page);

    // The trip's bookings and documents download together.
    const pack = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download all files as a ZIP' }).click();
    expect((await pack).suggestedFilename()).toBe('documents.zip');
  });
});
