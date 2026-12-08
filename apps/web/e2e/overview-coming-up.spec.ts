import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { comingUp } from './support/overview';
import { signUpAndEnterApp } from './support/session';
import { addInArea } from './support/area';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A day this many days from today, as a date input takes it. */
function dayFromToday(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

async function addVehicle(page: Page, name: string, registrationExpires: string | null) {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await page.getByLabel('Name').fill(name);
  if (registrationExpires === null) {
    await page.getByLabel('How well do you know this date?').nth(0).selectOption('missing');
  } else {
    await page.getByLabel('Registration expires').fill(registrationExpires);
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

/** The API's calendar data, not the Calendar page (whose links Next prefetches as `/app/calendar?day=…`). */
const CALENDAR_DATA_REQUEST = /\/v1\/workspaces\/[^/]+\/calendar\?/;

test.describe('Overview: Coming up and Next 14 days', () => {
  test('an overdue Task is marked done from Coming up, and Undo reopens it', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Productivity');
    await addInArea(page, 'Add a task');
    await page.getByLabel('Name').fill('File the return');
    await page.getByLabel('Due on').fill(dayFromToday(-5));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('File the return');
    await page.getByRole('link', { name: 'Overview' }).click();

    const row = comingUp(page).getByRole('listitem').filter({ hasText: 'File the return' });
    await expect(row.getByText('Overdue', { exact: true })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await row.getByRole('button', { name: 'Actions for File the return' }).click();
    await page.getByRole('menuitem', { name: 'Mark done' }).click();
    await expect(row).toHaveCount(0);
    const toast = page.getByRole('listitem').filter({ hasText: 'Marked done: File the return' });
    await expect(toast).toBeVisible();

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toBeVisible();
    await expect(row.getByText('Overdue', { exact: true })).toBeVisible();
  });

  test('a missing date becomes a Task to find it, linked to the record', async ({ page }) => {
    await signUpAndEnterApp(page);
    await addVehicle(page, 'Family car', null);
    await page.getByRole('link', { name: 'Overview' }).click();

    const toFind = comingUp(page).locator('[data-slot="dates-to-find"]');
    await expect(toFind).toContainText('Family car has no date for');
    await toFind.getByRole('button', { name: 'Make a task to find it' }).click();

    const toast = page.getByRole('listitem').filter({ hasText: 'Made a task to find a date' });
    await expect(toast).toBeVisible();
    await toast.getByRole('link', { name: 'Open the task' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Find a date for Family car',
    );
    await expect(page.getByRole('link', { name: 'Family car' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('the page asks for the calendar once, and a failed calendar leaves Coming up alone', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addVehicle(page, 'Family car', dayFromToday(10));
    const calendarRequests: string[] = [];
    page.on('request', (request) => {
      if (CALENDAR_DATA_REQUEST.test(request.url()) && !request.url().includes('feed')) {
        calendarRequests.push(request.url());
      }
    });
    await page.getByRole('link', { name: 'Overview' }).click();
    await expect(page.getByRole('region', { name: 'Next 14 days' })).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'The next 14 days' }).getByRole('link'),
    ).toHaveCount(1);
    expect(calendarRequests).toHaveLength(1);

    await page.route(CALENDAR_DATA_REQUEST, (route) => route.abort());
    await page.reload();
    // The request is retried a few times before the card gives up and says so.
    await expect(page.getByRole('region', { name: 'Next 14 days' }).getByRole('alert')).toBeVisible(
      {
        timeout: 20_000,
      },
    );
    await expect(
      comingUp(page).getByRole('listitem').filter({ hasText: 'Family car' }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
