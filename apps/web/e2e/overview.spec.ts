import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { comingUp, expectOnOverview } from './support/overview';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A day this many days from today, as a date input takes it. */
function dayFromToday(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

async function addRecord(
  page: Page,
  module: string,
  add: string,
  name: string,
  dateLabel: string,
  date: string,
): Promise<void> {
  await openAppLink(page, module);
  await page.getByRole('link', { name: add }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel(dateLabel).fill(date);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test.describe('Overview and calendar', () => {
  test('a user lands on what needs them first, then an area card they can hide, and the latest changes', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await expectOnOverview(page);
    await expect(page.getByText('Add your first record')).toBeVisible();

    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      dayFromToday(10),
    );
    await addRecord(
      page,
      'Productivity',
      'Add a task',
      'File the return',
      'Due on',
      dayFromToday(-5),
    );
    await page.getByRole('link', { name: 'Overview' }).click();

    // The greeting counts what needs them, and Coming up lists it with a status in words.
    await expect(page.getByRole('heading', { level: 1 })).toContainText('One date coming up.');
    const task = comingUp(page).getByRole('listitem').filter({ hasText: 'File the return' });
    await expect(task.getByText('Overdue', { exact: true })).toBeVisible();
    await expect(task).toContainText('5 days ago');
    const car = comingUp(page).getByRole('listitem').filter({ hasText: 'Family car' });
    await expect(car.getByText('Later', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your areas' })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Assets & Possessions' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible();
    await expect(page.getByText('added').first()).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Hide Productivity' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hidden areas' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Hidden areas' })).toBeVisible();
    await page.getByRole('button', { name: 'Show Productivity' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeVisible();

    await page.getByRole('button', { name: 'Move later: Productivity' }).click();
    const cards = page
      .getByRole('region', { name: 'Your areas' })
      .getByRole('heading', { level: 3 });
    await expect(cards.first()).toHaveText('Assets & Possessions');
    await expectNoAccessibilityViolations(page);
  });

  test('a user sees Events and Key dates together on the calendar, tells them apart and filters them', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const soon = dayFromToday(3);
    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      soon,
    );
    await addRecord(
      page,
      'Travel & Experiences',
      'Add a booking',
      'Flight to Berlin',
      'Starts at',
      soon,
    );

    await page.getByRole('link', { name: 'Calendar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calendar');
    if (new Date(soon).getUTCMonth() !== new Date().getMonth()) {
      await page.getByRole('button', { name: 'Next month' }).click();
    }

    const event = page.locator('[data-kind="event"]', { hasText: 'Flight to Berlin' });
    const keyDate = page.locator('[data-kind="keyDate"]', { hasText: 'Family car' });
    await expect(event).toBeVisible();
    await expect(event.getByText('Event', { exact: true })).toBeVisible();
    await expect(event.locator('[data-slot="status-pill"] svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(keyDate).toBeVisible();
    await expect(keyDate.getByText('Key date', { exact: true })).toBeVisible();
    await expect(keyDate.locator('[data-slot="status-pill"] svg[aria-hidden="true"]')).toHaveCount(
      1,
    );
    await expectNoAccessibilityViolations(page);

    await page.getByLabel('Area').selectOption({ label: 'Travel & Experiences' });
    await expect(event).toBeVisible();
    await expect(keyDate).toBeHidden();

    await page.getByLabel('Area').selectOption({ label: 'All' });
    await page.getByLabel('Kind of record').selectOption({ label: 'Vehicle' });
    await expect(keyDate).toBeVisible();
    await expect(event).toBeHidden();
    await expectNoAccessibilityViolations(page);
  });
});
