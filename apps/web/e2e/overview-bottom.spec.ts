import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openQuickAdd } from './support/app-nav';
import { addRecord, dayFromToday, expectOnOverview } from './support/overview';
import { signUpAndEnterApp } from './support/session';

const DAY_MS = 24 * 60 * 60 * 1000;
const INBOX_NUDGE_DAYS = 3;
const CAPTURES_REQUEST = /\/v1\/workspaces\/[^/]+\/captures$/;

/** Puts a note in the Inbox through Quick add, then returns to the Overview. */
async function captureNote(page: Page, text: string): Promise<void> {
  await openQuickAdd(page);
  await page.getByLabel('What do you want to remember?').fill(text);
  await page.getByRole('button', { name: 'Add to Inbox' }).click();
  await expect(page.getByText('Added to your Inbox.')).toBeVisible();
  await page.goto('/app');
  await expectOnOverview(page);
}

/**
 * Makes the oldest capture the Inbox lists look as if it was captured this many days ago. The
 * browser journeys have no clock to move, so the real response is read and its date aged: the
 * page, the nudge rule and the count are all the real ones.
 */
async function ageOldestCapture(page: Page, days: number): Promise<void> {
  await page.route(CAPTURES_REQUEST, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const body = (await response.json()) as { captures: { capturedAt: string }[] };
    const oldest = body.captures.at(-1);
    if (oldest !== undefined)
      oldest.capturedAt = new Date(Date.now() - days * DAY_MS).toISOString();
    await route.fulfill({ response, json: body });
  });
}

const nudgeWords = (page: Page) => page.getByText(/waiting in your Inbox/);

test.describe('Overview, the Inbox nudge', () => {
  test('stays out of the way until a capture has waited three days, then points at the Inbox', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await expectOnOverview(page);
    await expect(nudgeWords(page)).toHaveCount(0);

    await captureNote(page, 'Garage quote for new brakes');
    await captureNote(page, 'Dentist letter');
    await expect(nudgeWords(page)).toHaveCount(0);

    await ageOldestCapture(page, INBOX_NUDGE_DAYS - 1);
    await page.reload();
    await expectOnOverview(page);
    await expect(page.getByRole('region', { name: 'Coming up' })).toBeVisible();
    await expect(nudgeWords(page)).toHaveCount(0);

    await page.unroute(CAPTURES_REQUEST);
    await ageOldestCapture(page, INBOX_NUDGE_DAYS);
    await page.reload();
    await expectOnOverview(page);
    // One sentence, with the count first, sitting under the decision card and above Coming up.
    const nudge = page.locator('[data-slot="notice-strip"]', { hasText: 'waiting in your Inbox' });
    await expect(nudge).toContainText(
      '2 things are waiting in your Inbox. They set no reminders until you sort them.',
    );
    const comingUpTop = (await page.getByRole('region', { name: 'Coming up' }).boundingBox())?.y;
    const nudgeTop = (await nudge.boundingBox())?.y ?? Infinity;
    expect(nudgeTop).toBeLessThan(comingUpTop ?? 0);
    await expectNoAccessibilityViolations(page);

    await nudge.getByRole('link', { name: 'Sort them in your Inbox' }).click();
    await expect(page).toHaveURL(/\/app\/inbox$/);
    // The Inbox asks for the captures again; let that request finish rather than end mid-flight.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
});

test.describe('Overview, What changed', () => {
  test('says so when nothing has changed, and otherwise names who changed what and when', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const changes = page.getByRole('region', { name: 'What changed' });
    await expect(changes.getByText('Nothing has changed yet.')).toBeVisible();

    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      dayFromToday(10),
    );
    await page.goto('/app');
    await expectOnOverview(page);
    await expect(changes.getByRole('link', { name: 'Family car' })).toBeVisible();
    await expect(changes).toContainText('Added Family car');
    await expect(changes).toContainText(/(Just now|1 minute ago) · by you/);
    await expect(changes.getByRole('button', { name: /Undo/ })).toHaveCount(0);
    await expect(changes.getByRole('link', { name: 'See all changes' })).toHaveAttribute(
      'href',
      '/app/activity',
    );
    await expectNoAccessibilityViolations(page);
  });

  test('offers Undo on what Omniva did on its own, and says when the record has changed since', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      dayFromToday(10),
    );

    // The browser journeys cannot make Omniva roll a renewal on, so the real newest entry is
    // told to be Omniva's undoable change; the card, its Undo and the toasts are the real ones.
    let undone = false;
    await page.route(/\/v1\/workspaces\/[^/]+\/activity\?limit=3$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { entries: Record<string, unknown>[] };
      const first = body.entries[0];
      if (first !== undefined && !undone) {
        Object.assign(first, {
          action: 'rolled_forward',
          actorUserId: null,
          isUndoable: true,
          automaticChangeId: 'automatic-change-1',
        });
      }
      await route.fulfill({ response, json: body });
    });
    let answer = 409;
    await page.route(/\/automatic-changes\/automatic-change-1\/undo$/, async (route) => {
      if (answer === 409) {
        await route.fulfill({ status: 409, json: { message: 'Changed since' } });
        return;
      }
      undone = true;
      await route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/app');
    await expectOnOverview(page);
    const changes = page.getByRole('region', { name: 'What changed' });
    await expect(changes).toContainText('Renewal moved on for Family car');
    await expect(changes).toContainText('by Omniva, automatic');
    const undo = changes.getByRole('button', { name: 'Undo: Renewal moved on for Family car' });
    await expectNoAccessibilityViolations(page);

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
      page.getByRole('status').filter({ hasText: 'Undone: Renewal moved on for Family car' }),
    ).toBeVisible();
    await expect(changes.getByRole('button', { name: /Undo/ })).toHaveCount(0);
  });
});

test.describe('Overview, Your areas', () => {
  test('shows each area with its next date and twelve weeks as a strip', async ({ page }) => {
    await signUpAndEnterApp(page);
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
      'Work van',
      'Registration expires',
      dayFromToday(10),
    );
    await addRecord(
      page,
      'Productivity',
      'Add a task',
      'File the return',
      'Due on',
      dayFromToday(80),
    );
    await page.goto('/app');
    await expectOnOverview(page);

    const areas = page.getByRole('region', { name: 'Your areas' });
    const assets = areas.getByRole('listitem').filter({ hasText: 'Assets' });
    await expect(assets).toContainText(/Next: (Family car|Work van), /);
    // Both dates fall in the second week (days 7 to 13), so that cell is the deep ink of two.
    // (On one day: the 14-day strip needs a day between two links to meet the 24px target size.)
    const cells = assets.locator('[data-slot="area-strip"] [data-dated]');
    await expect(cells).toHaveCount(12);
    await expect(cells.nth(0)).toHaveAttribute('data-dated', '0');
    await expect(cells.nth(1)).toHaveAttribute('data-dated', '2');
    await expect(assets.getByText('1 dated week in the next 12')).toBeAttached();
    await expect(assets.locator('[data-slot="area-strip"]')).toHaveAttribute('aria-hidden', 'true');

    const tasks = areas.getByRole('listitem').filter({ hasText: 'Productivity' });
    await expect(tasks.locator('[data-slot="area-strip"] [data-dated]').nth(11)).toHaveAttribute(
      'data-dated',
      '1',
    );
    await expectNoAccessibilityViolations(page);
  });

  test('rearranges with buttons, and keeps focus where the user is working', async ({ page }) => {
    await signUpAndEnterApp(page);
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
      dayFromToday(12),
    );
    await page.goto('/app');
    await expectOnOverview(page);

    const areas = page.getByRole('region', { name: 'Your areas' });
    const names = areas.getByRole('heading', { level: 3 });
    await expect(names).toHaveCount(2);
    const first = (await names.first().textContent()) ?? '';
    const second = (await names.last().textContent()) ?? '';

    await areas.getByRole('button', { name: 'Rearrange' }).click();
    const moveLater = areas.getByRole('button', { name: `Move later: ${first}` });
    await moveLater.focus();
    await page.keyboard.press('Enter');
    await expect(names.first()).toContainText(second);
    // The card reached the end, where its Move later no longer does anything, and still has focus.
    await expect(moveLater).toBeFocused();
    await expect(moveLater).toHaveAttribute('aria-disabled', 'true');
    await expectNoAccessibilityViolations(page);

    await areas.getByRole('button', { name: `Hide ${second}` }).click();
    await expect(areas.getByRole('heading', { name: 'Hidden areas' })).toBeVisible();
    await expect(areas.getByRole('button', { name: `Show again: ${second}` })).toBeFocused();
    await areas.getByRole('button', { name: `Show again: ${second}` }).click();
    await expect(areas.getByRole('button', { name: `Hide ${second}` })).toBeFocused();

    await areas.getByRole('button', { name: 'Done' }).click();
    await expect(areas.getByRole('button', { name: 'Rearrange' })).toBeFocused();
    await expect(areas.getByRole('button', { name: /^Move / })).toHaveCount(0);
  });
});
