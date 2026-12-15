import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { addInArea, openNewMenu } from './support/area';
import { dayFromToday } from './support/days';
import { comingUp, shortDayWording } from './support/overview';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

/** Adds a Task in Productivity, with a due date and how it repeats when they are given. */
async function addTask(
  page: Page,
  name: string,
  options: { readonly due?: string; readonly repeats?: 'Week' | 'Month' | 'Year' } = {},
): Promise<void> {
  await openAppLink(page, 'Productivity');
  await addInArea(page, 'Add a task');
  await page.getByLabel('Name').fill(name);
  if (options.due !== undefined) await page.getByLabel('Due on').fill(options.due);
  if (options.repeats !== undefined) {
    await page
      .getByRole('radiogroup', { name: 'Repeats' })
      .getByRole('radio', { name: options.repeats })
      .click();
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

/** The line on a Task's page that gives the day it is due. */
function dueLine(page: Page) {
  return page.getByRole('listitem').filter({ hasText: /^Due on/ });
}

test.describe('Tasks can be done and can repeat', () => {
  test('a task linked to nothing is marked done from its own page, and reopened', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addTask(page, 'Water the plants');

    await expect(page.getByText('Task · Open', { exact: true })).toBeVisible();
    await keepScreenshot(page, 'u05-task-page', testInfo.project.name);
    await page.getByRole('button', { name: 'Mark done: Water the plants' }).click();

    await expect(page.getByText('Task · Done', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mark done/ })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Reopen: Water the plants' }).click();
    await expect(page.getByText('Task · Open', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark done: Water the plants' })).toBeVisible();
  });

  test('a task is marked done and reopened from the Productivity list', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addTask(page, 'Book the MOT', { due: dayFromToday(3) });
    await openAppLink(page, 'Productivity');

    const row = page
      .locator('li:has([data-slot="record-row"])')
      .filter({ hasText: 'Book the MOT' });
    await keepScreenshot(page, 'u05-productivity-list', testInfo.project.name);
    await row.getByRole('button', { name: 'Mark done: Book the MOT' }).click();

    await expect(row.getByText('Done', { exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: /^Mark done/ })).toHaveCount(0);
    // The button sits inside the row and never covers its text.
    const rowBox = await row.boundingBox();
    const buttonBox = await row.getByRole('button', { name: 'Reopen: Book the MOT' }).boundingBox();
    if (rowBox === null || buttonBox === null)
      throw new Error('The row or its button is not shown');
    expect(buttonBox.x).toBeGreaterThanOrEqual(rowBox.x);
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
    expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height);
    await expectNoAccessibilityViolations(page);

    await row.getByRole('button', { name: 'Reopen: Book the MOT' }).click();
    await expect(row.getByRole('button', { name: 'Mark done: Book the MOT' })).toBeVisible();
  });

  test('a task that is not overdue is marked done from its Coming up row, with Undo', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addTask(page, 'Renew the licence', { due: dayFromToday(3) });
    await page.getByRole('link', { name: 'Overview' }).click();

    const row = comingUp(page).getByRole('listitem').filter({ hasText: 'Renew the licence' });
    await expect(row.getByText('Soon', { exact: true })).toBeVisible();
    await row.getByRole('button', { name: 'Actions for Renew the licence' }).click();
    await page.getByRole('menuitem', { name: 'Mark done' }).click();
    await expect(row).toHaveCount(0);

    const toast = page.getByRole('listitem').filter({ hasText: 'Marked done: Renew the licence' });
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toBeVisible();
  });

  test('a repeating task moves to its next date when done, History says so, and Undo puts the date back', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const due = dayFromToday(2);
    const next = dayFromToday(9);
    await addTask(page, 'Take the bins out', { due, repeats: 'Week' });
    await expect(dueLine(page)).toContainText(shortDayWording(due));
    await keepScreenshot(page, 'u05-repeating-task', testInfo.project.name);

    await page.getByRole('button', { name: 'Mark done: Take the bins out' }).click();

    const toast = page
      .getByRole('listitem')
      .filter({ hasText: `Done: Take the bins out. Next due ${shortDayWording(next)}.` });
    await expect(toast).toBeVisible();
    // It stays open, on its next date.
    await expect(page.getByText('Task · Open', { exact: true })).toBeVisible();
    await expect(dueLine(page)).toContainText(shortDayWording(next));
    const history = page.locator('#record-history');
    await expect(history).toContainText(`Done, next due ${shortDayWording(next)}`);
    await expectNoAccessibilityViolations(page);

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(dueLine(page)).toContainText(shortDayWording(due));
  });

  test('a task can be made to repeat from its edit form, and to stop', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addTask(page, 'Pay the window cleaner', { due: dayFromToday(5) });
    await page.getByRole('link', { name: 'Edit', exact: true }).click();
    const repeats = page.getByRole('radiogroup', { name: 'Repeats' });
    await expect(repeats.getByRole('radio', { name: 'No' })).toBeChecked();
    // A task has no auto-renewing switch: only an Obligation renews on its own.
    await expect(page.getByRole('switch')).toHaveCount(0);
    await repeats.getByRole('radio', { name: 'Month' }).click();
    await keepScreenshot(page, 'u05-repeats-field', testInfo.project.name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pay the window cleaner');

    await page.getByRole('link', { name: 'Edit', exact: true }).click();
    await expect(repeats.getByRole('radio', { name: 'Month' })).toBeChecked();
    await repeats.getByRole('radio', { name: 'No' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('link', { name: 'Edit', exact: true }).click();
    await expect(repeats.getByRole('radio', { name: 'No' })).toBeChecked();
  });

  test('a repeating task asks for an exact date', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Productivity');
    await addInArea(page, 'Add a task');
    await page.getByLabel('Name').fill('Check the smoke alarms');
    await page
      .getByRole('radiogroup', { name: 'Repeats' })
      .getByRole('radio', { name: 'Year' })
      .click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByText(/Add the exact date so Omniva can work out/)).toBeVisible();
    await expect(page).toHaveURL(/\/app\/.*new|\/new/);
  });

  test('a custom Event type offers Repeats on its first date', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Productivity');
    await openNewMenu(page);
    await page.getByRole('menuitem', { name: 'Make your own type…' }).click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Choir practice');
    await page.getByLabel('What kind of thing is it?').selectOption('event');
    await page.getByRole('button', { name: 'Add a detail' }).click();
    const detail = page.getByRole('group', { name: 'Detail 1' });
    await detail.getByLabel('Detail name').fill('Rehearsal');
    await detail.getByLabel('Kind of detail').selectOption('date');
    await detail.getByRole('switch', { name: 'This is an important date' }).click();
    await page.getByRole('button', { name: 'Make this type' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Choir practice');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Thursday rehearsal');
    await page.getByLabel('Rehearsal').fill(dayFromToday(4));
    await page
      .getByRole('radiogroup', { name: 'Repeats' })
      .getByRole('radio', { name: 'Week' })
      .click();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thursday rehearsal');

    await page.getByRole('link', { name: 'Edit', exact: true }).click();
    await expect(
      page.getByRole('radiogroup', { name: 'Repeats' }).getByRole('radio', { name: 'Week' }),
    ).toBeChecked();
  });
});
