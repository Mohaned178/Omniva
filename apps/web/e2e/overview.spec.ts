import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { addRecord, comingUp, expectOnOverview } from './support/overview';
import { dayFromToday } from './support/days';

/** Under this width the calendar is the phone's strip and list, not the month grid. */
const PHONE_WIDTH = 768;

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
      'Assets & Possessions',
      'Add a vehicle',
      'Old van',
      'Registration expires',
      dayFromToday(20),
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
    await expect(car.getByText('Soon', { exact: true })).toBeVisible();
    const van = comingUp(page).getByRole('listitem').filter({ hasText: 'Old van' });
    await expect(van.getByText('Later', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your areas' })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Assets & Possessions' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible();
    const changes = page.getByRole('region', { name: 'What changed' });
    await expect(changes).toContainText('Added File the return');
    await expect(changes).toContainText('Added Family car');
    await expect(changes).toContainText('by you');
    await expectNoAccessibilityViolations(page);

    // At rest the cards carry no buttons; Rearrange opens them, and Done closes them again.
    const areas = page.getByRole('region', { name: 'Your areas' });
    await expect(areas.getByRole('button', { name: 'Hide Productivity' })).toHaveCount(0);
    await areas.getByRole('button', { name: 'Rearrange' }).click();
    await expect(areas.getByRole('button', { name: 'Done' })).toBeVisible();
    await areas.getByRole('button', { name: 'Hide Productivity' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hidden areas' })).toBeVisible();

    // The choice is kept, and the hidden areas are listed only while rearranging.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Assets & Possessions' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hidden areas' })).toBeHidden();
    await areas.getByRole('button', { name: 'Rearrange' }).click();
    await expect(page.getByRole('heading', { name: 'Hidden areas' })).toBeVisible();
    await areas.getByRole('button', { name: 'Show again: Productivity' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Productivity' })).toBeVisible();

    await areas.getByRole('button', { name: 'Move later: Productivity' }).click();
    const cards = areas.getByRole('heading', { level: 3 });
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
    const isPhone = (page.viewportSize()?.width ?? 0) < PHONE_WIDTH;
    const monthOf = (isoDay: string) =>
      new Date(`${isoDay}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    // The page's title is the month, in the workspace's time zone (UTC until one is chosen).
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(monthOf(dayFromToday(0)));
    if (monthOf(soon) !== monthOf(dayFromToday(0))) {
      await page.getByRole('button', { name: 'Next month' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(monthOf(soon));
    }

    // Open the day the two entries fall on: a day of the grid, or of the phone's strip.
    await page.locator(`button[data-day="${soon}"], li[data-day="${soon}"] > button`).click();
    const event = page.locator('[data-kind="event"]', { hasText: 'Flight to Berlin' });
    const keyDate = page.locator('[data-kind="keyDate"]', { hasText: 'Family car' });
    await expect(event).toBeVisible();
    await expect(event.getByText('Event', { exact: true })).toBeVisible();
    await expect(keyDate).toBeVisible();
    await expect(keyDate.getByText('Key date', { exact: true })).toBeVisible();
    // The two kinds differ by more than colour: the kind in words, and a solid or a dashed outline.
    if (isPhone) {
      await expect(event.getByRole('link')).toHaveCSS('border-top-style', 'solid');
      await expect(keyDate.getByRole('link')).toHaveCSS('border-top-style', 'dashed');
    } else {
      // In the grid a Key date's tag is dashed and carries a diamond; an Event's is a solid bar.
      const keyDateTag = page.locator('[data-entry="keyDate"]', { hasText: 'Family car' });
      await expect(keyDateTag).toHaveCSS('border-top-style', 'dashed');
      await expect(keyDateTag.locator('svg')).toHaveCount(1);
      const eventTag = page.locator('[data-entry="event"]', { hasText: 'Flight to Berlin' });
      await expect(eventTag).toBeVisible();
      await expect(eventTag.locator('svg')).toHaveCount(0);
    }
    await expectNoAccessibilityViolations(page);

    const chooseArea = async (label: string, short: string) => {
      if (isPhone) {
        await page.getByRole('button', { name: short, exact: true }).click();
      } else {
        await page.getByLabel('Area').selectOption({ label });
      }
    };
    await chooseArea('Travel & Experiences', 'Travel');
    await expect(event).toBeVisible();
    await expect(keyDate).toBeHidden();

    await chooseArea('All areas', 'All areas');
    await page.getByLabel('Kind of record').selectOption({ label: 'Vehicle' });
    await expect(keyDate).toBeVisible();
    await expect(event).toBeHidden();
    await page.getByLabel('Kind of record').selectOption({ label: 'All kinds of record' });

    // Events and Key dates can be shown apart (story 126).
    await page.getByLabel('Show').selectOption({ label: 'Events' });
    await expect(event).toBeVisible();
    await expect(keyDate).toBeHidden();
    await page.getByLabel('Show').selectOption({ label: 'Key dates' });
    await expect(keyDate).toBeVisible();
    await expect(event).toBeHidden();
    await expectNoAccessibilityViolations(page);
  });
  test('the calendar opens on today, words an empty day kindly and says when a record is reminded', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const soon = dayFromToday(3);
    const isPhone = (page.viewportSize()?.width ?? 0) < PHONE_WIDTH;
    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      soon,
    );

    await page.getByRole('link', { name: 'Calendar' }).click();
    await expect(page.getByText('Nothing on this day. Enjoy it.')).toBeVisible();
    if (!isPhone) {
      await expect(page.getByText('No items')).toBeVisible();
      const panel = page.getByRole('region', { name: /^\w{3} \d{1,2} \w+$/ });
      await expect(panel).toContainText(String(new Date().getUTCDate()));
    }

    // The Overview's strip leads here on the day it names.
    await page.goto(`/app/calendar?day=${soon}`);
    await expect(page.locator('[data-kind="keyDate"]', { hasText: 'Family car' })).toBeVisible();
    if (isPhone) {
      await expect(page.getByText('Reminder sent by email')).toBeVisible();
    } else {
      await expect(page.getByText('1 item')).toBeVisible();
      await expect(page.getByText(/Assets · Reminders? .+ before, sent by email/)).toBeVisible();
      await page.getByRole('link', { name: 'Open record: Family car' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    }
  });
});
