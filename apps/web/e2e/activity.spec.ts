import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

/** The heading of each day's card, newest day first. */
const dayHeadings = (page: Page) =>
  page
    .locator('[data-slot="section-card"]')
    .filter({ has: page.getByRole('list') })
    .getByRole('heading');

test.describe('Activity Timeline', () => {
  test('a user sees what changed in their workspace and, in a record’s history, what it was and became', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByLabel('Model').fill('Corolla');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Name').fill('Weekend car');
    await page.getByLabel('Model').fill('Yaris');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekend car');

    const history = page.getByRole('list', { name: 'History' });
    await expect(history).toContainText('Name: Family car → Weekend car');
    await expect(history).toContainText('Model: Corolla → Yaris');

    await openAppLink(page, 'Activity');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Activity');
    // Each day is its own card and list, under its heading; today's changes are under "Today".
    await expect(dayHeadings(page)).toHaveText(['Today']);
    const entries = page.getByRole('list', { name: 'Today' }).getByRole('listitem');
    await expect(entries).toHaveText([
      /Changed\s*Weekend car.*by you · \d\d:\d\d/,
      /Added\s*Weekend car.*by you · \d\d:\d\d/,
    ]);
    await expect(page.getByRole('button', { name: /Undo/ })).toBeHidden();
    await expectNoAccessibilityViolations(page);

    await entries.first().getByRole('link', { name: 'Weekend car' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekend car');
  });

  test('groups changes by day, and offers Undo on what Omniva did on its own', async ({ page }) => {
    await signUpAndEnterApp(page);
    // The browser journeys cannot make Omniva act or spread changes over days, so the API's
    // answer is told what to hold; the page, its Undo and the message are the real ones.
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 1, 0);
    const at = (daysAgo: number, time: string): string => {
      const day = new Date(startOfToday.getTime() - daysAgo * 86_400_000);
      return `${day.toISOString().slice(0, 10)}T${time}.000Z`;
    };
    const entry = (
      id: string,
      action: string,
      title: string,
      occurredAt: string,
      by: string | null,
    ) => ({
      id,
      action,
      recordId: `record-${id}`,
      recordTitle: title,
      importBatchId: null,
      importedCount: null,
      actorUserId: by,
      occurredAt,
      automaticChangeId: by === null ? `automatic-${id}` : null,
      isUndoable: by === null,
      isUndone: false,
    });
    let undone = false;
    await page.route(/\/v1\/workspaces\/[^/]+\/activity$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { entries: unknown[] };
      body.entries = [
        {
          ...entry('a', 'rolled_forward', 'Spotify', startOfToday.toISOString(), null),
          isUndoable: !undone,
          isUndone: false,
        },
        entry('b', 'created', 'Toyota Corolla', at(1, '18:03:00'), 'someone'),
        entry('c', 'updated', 'Passport', at(1, '17:55:00'), 'someone'),
        entry('d', 'expired', 'Old driving licence', at(3, '00:05:00'), null),
      ];
      await route.fulfill({ response, json: body });
    });
    let answer = 409;
    await page.route(/\/automatic-changes\/automatic-a\/undo$/, async (route) => {
      if (answer === 409) {
        await route.fulfill({ status: 409, json: { message: 'Changed since' } });
        return;
      }
      undone = true;
      await route.fulfill({ status: 200, json: {} });
    });

    await openAppLink(page, 'Activity');
    await expect(dayHeadings(page)).toHaveText(['Today', 'Yesterday', /^\w+ \d{1,2} \w+$/]);
    const today = page.getByRole('list', { name: 'Today' }).getByRole('listitem');
    await expect(today).toHaveText([/Renewal moved on for\s*Spotify.*by Omniva/]);
    const yesterday = page.getByRole('list', { name: 'Yesterday' }).getByRole('listitem');
    await expect(yesterday).toHaveText([
      /Added\s*Toyota Corolla.*by another member · 18:03/,
      /Changed\s*Passport.*by another member · 17:55/,
    ]);
    await expect(yesterday.getByRole('button', { name: /Undo/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Undo/ })).toHaveCount(2);
    await expectNoAccessibilityViolations(page);

    const undo = today.getByRole('button', { name: 'Undo: Renewal moved on for Spotify' });
    await undo.click();
    await expect(
      page.getByRole('status').filter({
        hasText: 'That change can’t be undone any more. The record was changed after it.',
      }),
    ).toBeVisible();
    await expect(undo).toBeVisible();

    answer = 200;
    await undo.click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Undone: Renewal moved on for Spotify' }),
    ).toBeVisible();
    await expect(today.getByRole('button', { name: /Undo/ })).toHaveCount(0);
  });
});
