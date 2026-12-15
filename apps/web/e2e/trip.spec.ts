import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { expectNoSidewaysScroll } from './support/layout';
import { keepScreenshot } from './support/screenshot';

const TRIP_STARTS_IN_DAYS = 60;
const TRIP_LASTS_DAYS = 7;
const PASSPORT_EXPIRES_IN_DAYS = 1500;
const SUGGESTION_TIMEOUT_MS = 30_000;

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
    await page.getByLabel('Starts on').fill(dayFromToday(TRIP_STARTS_IN_DAYS));
    await page.getByLabel('Ends on').fill(dayFromToday(TRIP_STARTS_IN_DAYS + TRIP_LASTS_DAYS));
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
    await page.getByLabel('Expires on').fill(dayFromToday(PASSPORT_EXPIRES_IN_DAYS));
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
    await page
      .getByRole('region', { name: 'Files' })
      .getByRole('link', { name: 'Download trip documents' })
      .click();
    expect((await pack).suggestedFilename()).toBe('documents.zip');
  });
});

const TRIP_STARTS_IN_WEEKS_DAYS = 56;

/** "Fri 14 Mar" for a day: the weekday, the day of the month and the month, as the page writes it. */
function weekdayDay(daysFromToday: number): string {
  const day = new Date(`${dayFromToday(daysFromToday)}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(day);
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })}`;
}

test.describe('the trip page', () => {
  test.setTimeout(120_000);

  test('a user sees a trip with its bookings in their own time zones, what it is expected to cost, and takes its documents', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await page.getByLabel('Main currency').selectOption('EUR');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();

    const trip = await createRecordViaApi(page, {
      typeKey: 'trip',
      title: 'Lisbon, March 2027',
      fields: {
        destination: 'Portugal',
        startsOn: dayFromToday(TRIP_STARTS_IN_WEEKS_DAYS),
        endsOn: dayFromToday(TRIP_STARTS_IN_WEEKS_DAYS + 4),
      },
    });
    const sam = await createRecordViaApi(page, {
      typeKey: 'person',
      title: 'Sam Rivera',
      fields: {},
    });
    await linkViaApi(page, { from: trip, to: sam, relationship: 'involves' });

    // Booked out of order, a flight with a time in London, a stay in Lisbon, and one with no start yet.
    const start = dayFromToday(TRIP_STARTS_IN_WEEKS_DAYS);
    const home = dayFromToday(TRIP_STARTS_IN_WEEKS_DAYS + 4);
    const bookings = [
      {
        title: 'Flight home',
        provider: 'TAP TP1350',
        code: 'K7QX2P',
        startsAt: `${home}T19:05+00:00[Europe/Lisbon]`,
      },
      {
        title: 'Train to Sintra',
        provider: 'CP',
        code: undefined,
        startsAt: undefined,
      },
      {
        title: 'Flight to Lisbon',
        provider: 'TAP TP1351',
        code: 'K7QX2P',
        startsAt: `${start}T07:40+00:00[Europe/London]`,
      },
    ];
    for (const { title, provider, code, startsAt } of bookings) {
      const id = await createRecordViaApi(page, {
        typeKey: 'booking',
        title,
        fields: {
          provider,
          ...(startsAt === undefined ? {} : { startsAt }),
          ...(code === undefined ? {} : { confirmationNumber: code }),
        },
      });
      await linkViaApi(page, { from: id, to: trip, relationship: 'part_of' });
    }
    // What is part of the trip is what it is expected to cost.
    for (const { title, amount } of [
      { title: 'Flights', amount: 55_000 },
      { title: 'Hotel Lisboa Plaza', amount: 69_000 },
    ]) {
      const id = await createRecordViaApi(page, {
        typeKey: 'cost',
        title,
        fields: { amount, currency: 'EUR' },
      });
      await linkViaApi(page, { from: id, to: trip, relationship: 'part_of' });
    }

    await openAppLink(page, 'Travel & Experiences');
    await page.getByRole('link', { name: /^Lisbon, March 2027/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lisbon, March 2027');

    // The header says where the trip is, when it runs and who is going.
    const header = page.locator('[data-slot="record-header"]');
    await expect(header.locator('[data-slot="type-art"]')).toBeVisible();
    await expect(header).toContainText('Trip · Portugal');
    await expect(header).toContainText('Upcoming · starts in 8 weeks');
    await expect(header).toContainText('1 traveller');
    await expect(header.getByRole('link', { name: 'Edit' })).toBeVisible();
    await expect(header.getByRole('link', { name: 'Download trip documents' })).toBeVisible();

    // One jump to each of the trip's sections.
    await expect(page.getByRole('list', { name: 'Jump to' }).getByRole('listitem')).toHaveText([
      'Before you go',
      'Bookings',
      'Dates',
      'Costs',
      'Connected',
      'Files',
      'History',
    ]);

    // Each booking keeps its own time, in the zone it was booked in, the earliest first.
    const list = page.getByRole('region', { name: 'Bookings' }).getByRole('list');
    const rows = list.getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Flight to Lisbon');
    await expect(rows.nth(0)).toContainText('TAP TP1351 · confirmation K7QX2P');
    await expect(rows.nth(0)).toContainText(
      `${weekdayDay(TRIP_STARTS_IN_WEEKS_DAYS)}, 07:40 London time`,
    );
    await expect(rows.nth(1)).toContainText('Flight home');
    await expect(rows.nth(1)).toContainText(
      `${weekdayDay(TRIP_STARTS_IN_WEEKS_DAYS + 4)}, 19:05 Lisbon time`,
    );
    // One with no start yet comes last, and says nothing of a time it does not have.
    await expect(rows.nth(2)).toContainText('Train to Sintra');
    await expect(rows.nth(2)).not.toContainText(' time');

    // The dates, and the day its documents must last to.
    const dates = page.getByRole('region', { name: 'Dates' });
    await expect(dates).toContainText('Documents valid until');
    await expect(dates).toContainText('The end of the trip plus 6 months');

    // What it is expected to cost: what is recorded so far, what is expected and the biggest cost, never marked as paid.
    const costs = page.getByRole('region', { name: 'Costs' });
    await expect(costs).toContainText('Expected costs are never marked as paid.');
    await expect(costs.getByRole('region', { name: 'So far' })).toContainText('€1,240');
    await expect(costs.getByRole('region', { name: 'So far' })).toContainText('Counts');
    await expect(costs.getByRole('region', { name: 'Biggest cost' })).toContainText('€690');
    await expect(costs.getByRole('region', { name: 'Biggest cost' })).toContainText(
      'Hotel Lisboa Plaza',
    );
    await expect(costs.getByRole('region', { name: 'So far' })).not.toContainText(/paid/i);

    // The people travelling are connected; the bookings are in their own card, not repeated.
    const connected = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(connected).toContainText('Sam Rivera');
    await expect(connected).not.toContainText('Flight to Lisbon');

    await expectNoAccessibilityViolations(page);
    await expectNoSidewaysScroll(page);
    await keepScreenshot(page, 'trip', testInfo.project.name);

    // A booking added from the trip is part of it.
    await page.getByRole('link', { name: 'Add a booking' }).click();
    await expect(page.getByText('This will be part of Lisbon, March 2027.')).toBeVisible();
    await page.getByLabel('Name').fill('Hotel Lisboa Plaza');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hotel Lisboa Plaza');
    await page
      .getByRole('region', { name: 'Connected', exact: true })
      .getByRole('link', { name: /Lisbon, March 2027/ })
      .click();
    await expect(page.getByRole('region', { name: 'Bookings' }).getByRole('listitem')).toHaveCount(
      4,
    );
  });
});

test.describe('a trip with only a booking linked', () => {
  test('does not say nothing is connected while its booking is listed above', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const trip = await createRecordViaApi(page, {
      typeKey: 'trip',
      title: 'Lisbon, March 2027',
      fields: {
        destination: 'Portugal',
        startsOn: dayFromToday(TRIP_STARTS_IN_DAYS),
        endsOn: dayFromToday(TRIP_STARTS_IN_DAYS + TRIP_LASTS_DAYS),
      },
    });
    const booking = await createRecordViaApi(page, {
      typeKey: 'booking',
      title: 'Flight to Lisbon',
      fields: { provider: 'TAP TP1351' },
    });
    await linkViaApi(page, { from: booking, to: trip, relationship: 'part_of' });

    await page.goto(`/app/records/${trip}`);

    await expect(
      page.getByRole('region', { name: 'Bookings' }).getByText('Flight to Lisbon'),
    ).toBeVisible();
    const connected = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(connected).toContainText('Nothing else is connected yet.');
    await expect(connected).not.toContainText('Nothing is linked');
    await keepScreenshot(page, 'trip-bookings-only', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
  });
});
