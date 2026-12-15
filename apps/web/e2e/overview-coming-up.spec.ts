import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { comingUp, longDayWording } from './support/overview';
import { signUpAndEnterApp } from './support/session';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { keepScreenshot } from './support/screenshot';

async function addVehicle(page: Page, name: string, registrationExpires: string | null) {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await page.getByLabel('Name').fill(name);
  if (registrationExpires === null) {
    await page.getByRole('button', { name: 'Not sure of the exact day?' }).first().click();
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

  test('Handled and Snooze say what they did, with Undo, and a snooze stops at the date', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addVehicle(page, 'Runabout', dayFromToday(20));
    await addVehicle(page, 'Tourer', dayFromToday(3));
    await page.getByRole('link', { name: 'Overview' }).click();

    const runabout = comingUp(page).getByRole('listitem').filter({ hasText: 'Runabout' });
    await runabout.getByRole('button', { name: 'Actions for Runabout' }).click();
    await page.getByRole('menuitem', { name: 'Snooze for a week' }).click();
    await expect(runabout).toHaveCount(0);
    const snoozed = page.getByRole('listitem').filter({ hasText: 'Noted. You will be reminded' });
    await expect(snoozed).toContainText(`Runabout again on ${longDayWording(dayFromToday(7))}.`);
    await keepScreenshot(page, 'u04-snooze-toast', testInfo.project.name);
    await snoozed.getByRole('button', { name: 'Undo' }).click();
    await expect(runabout).toBeVisible();

    // The date is in three days, so a week would pass it: the snooze stops at the date.
    const tourer = comingUp(page).getByRole('listitem').filter({ hasText: 'Tourer' });
    await tourer.getByRole('button', { name: 'Actions for Tourer' }).click();
    await page.getByRole('menuitem', { name: 'Snooze for a week' }).click();
    const tourerSnoozed = page
      .getByRole('listitem')
      .filter({ hasText: 'Noted. You will be reminded about Tourer' });
    await expect(tourerSnoozed).toContainText(`again on ${longDayWording(dayFromToday(3))}.`);
    await tourerSnoozed.getByRole('button', { name: 'Undo' }).click();
    await expect(tourer).toBeVisible();

    await tourer.getByRole('button', { name: 'Actions for Tourer' }).click();
    await page.getByRole('menuitem', { name: 'Handled' }).click();
    await expect(tourer).toHaveCount(0);
    const handled = page.getByRole('listitem').filter({ hasText: 'Noted. You won’t be reminded' });
    await expect(handled).toContainText('Tourer');
    await expectNoAccessibilityViolations(page);
    await handled.getByRole('button', { name: 'Undo' }).click();
    await expect(tourer).toBeVisible();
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

  test('once the Task exists the Overview points to it instead of offering to make another', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addVehicle(page, 'Family car', null);
    await page.getByRole('link', { name: 'Overview' }).click();

    const toFind = comingUp(page).locator('[data-slot="dates-to-find"]');
    await toFind.getByRole('button', { name: 'Make a task to find it' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Made a task' })).toBeVisible();

    // The button is gone, so a second click cannot make a duplicate; a link to the task is there.
    await expect(toFind.getByRole('button', { name: 'Make a task to find it' })).toHaveCount(0);
    await expect(toFind.getByRole('link', { name: 'See the task' })).toBeVisible();
    await keepScreenshot(page, 'u05-dates-to-find', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
    await page.reload();
    await expect(toFind.getByRole('button', { name: 'Make a task to find it' })).toHaveCount(0);

    await toFind.getByRole('link', { name: 'See the task' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Find a date for Family car',
    );
    // Done, it is no longer the task finding the date, so the Overview offers to make one again.
    await page.getByRole('button', { name: /^Mark done: Find a date/ }).click();
    await page.getByRole('link', { name: 'Overview' }).click();
    await expect(toFind.getByRole('button', { name: 'Make a task to find it' })).toBeVisible();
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
