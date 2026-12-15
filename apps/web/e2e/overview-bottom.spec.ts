import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openQuickAdd } from './support/app-nav';
import { addRecord, expectOnOverview } from './support/overview';
import { dayFromToday } from './support/days';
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

/** Every day link of the 14-day strip is at least 24px each way and clear of the others (WCAG 2.5.8). */
async function expectDayLinksToBeTargets(page: Page): Promise<void> {
  const links = page.locator('[data-slot="day-strip"] a');
  const boxes = await links.evaluateAll((all) =>
    all.map((link) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  expect(boxes.length).toBeGreaterThanOrEqual(2);
  for (const box of boxes) {
    expect(box.width).toBeGreaterThanOrEqual(24 - 0.01);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
  for (const [index, box] of boxes.entries()) {
    for (const other of boxes.slice(index + 1)) {
      const apart = box.x + box.width <= other.x + 0.01 || other.x + other.width <= box.x + 0.01;
      const above = box.y + box.height <= other.y || other.y + other.height <= box.y;
      expect(apart || above).toBe(true);
    }
  }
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
          isUndone: false,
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
      dayFromToday(11),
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
    await expect(assets).toContainText('Next: Family car, ');
    // Both dates (days 10 and 11) fall in the second week, so that cell is the deep ink of two; axe
    // also checks the strip's two neighbouring day links for the 24px target size.
    const cells = assets.locator('[data-slot="area-strip"] [data-dated]');
    await expect(cells).toHaveCount(12);
    await expect(cells.nth(0)).toHaveAttribute('data-dated', '0');
    await expect(cells.nth(1)).toHaveAttribute('data-dated', '2');
    await expect(assets.getByText('1 dated week in the next 12')).toBeAttached();
    await expectDayLinksToBeTargets(page);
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

test.describe('Overview, Next 14 days', () => {
  test('is one row where 14 cells keep 24px apart, and two rows of seven where they would not', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Family car',
      'Registration expires',
      dayFromToday(3),
    );
    await addRecord(
      page,
      'Assets & Possessions',
      'Add a vehicle',
      'Work van',
      'Registration expires',
      dayFromToday(4),
    );
    await page.goto('/app');
    await expectOnOverview(page);

    const days = page.locator('[data-slot="day-strip"] > li');
    await expect(days).toHaveCount(14);
    const rowsOf = async (): Promise<number> =>
      new Set(await days.evaluateAll((all) => all.map((day) => day.getBoundingClientRect().y)))
        .size;

    // Wide enough for a row of 14 at a 24px pitch, as on a computer or the Overview's tablet column.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(rowsOf).toBe(1);
    await expectDayLinksToBeTargets(page);
    await expectNoAccessibilityViolations(page);

    // On a narrow phone the strip lays out as two rows of seven, starting with today's cell.
    await page.setViewportSize({ width: 320, height: 800 });
    await expect.poll(rowsOf).toBe(2);
    const ys = await days.evaluateAll((all) => all.map((day) => day.getBoundingClientRect().y));
    expect(new Set(ys.slice(0, 7)).size).toBe(1);
    expect(new Set(ys.slice(7)).size).toBe(1);
    await expect(days.first()).toHaveAttribute('aria-current', 'date');
    await expect(page.locator('[data-slot="day-strip"] [aria-current]')).toHaveCount(1);
    await expectDayLinksToBeTargets(page);
    await expectNoAccessibilityViolations(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
