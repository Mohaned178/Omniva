import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { API_URL } from './support/api';
import { dayFromToday } from './support/days';
import { comingUp, shortDayWording } from './support/overview';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

const WEEKS_AHEAD = 4;
const DAYS_PER_WEEK = 7;
const WARRANTY_DAYS_AHEAD = 200;

/** Makes a vehicle with two dates, one date missing, tags and a custom field. */
async function addCar(page: Page): Promise<string> {
  const id = await createRecordViaApi(page, {
    typeKey: 'vehicle',
    title: 'Toyota Corolla',
    fields: {
      registrationNumber: 'AB12 CDE',
      purchasePrice: 2140000,
      currency: 'EUR',
      registrationExpiresOn: dayFromToday(WEEKS_AHEAD * DAYS_PER_WEEK),
      warrantyExpiresOn: dayFromToday(WARRANTY_DAYS_AHEAD),
    },
    tags: ['car', 'family'],
    customFields: [{ label: 'Mileage note', value: '42,000 km' }],
  });
  await page.goto(`/app/records/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Toyota Corolla');
  return id;
}

test.describe('a record’s page', () => {
  test('a user sees the header, their dates as tiles, and the details with tags and custom fields', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addCar(page);

    // The header names the area it is in, what it is and where it stands.
    const breadcrumbs = page.getByRole('list', { name: 'Breadcrumbs' });
    await expect(breadcrumbs.getByRole('link', { name: 'Assets' })).toHaveAttribute(
      'href',
      '/app/assets',
    );
    await expect(breadcrumbs).toContainText('Toyota Corolla');
    await expect(page.getByText('Vehicle · Owned')).toBeVisible();
    await expect(page.getByText(/^Under warranty until \w{3} \d{4}$/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Archive' })).toBeVisible();

    // Each Key date is a tile: what it is, the day, the reminder in words and how far away.
    const dates = page.getByRole('region', { name: 'Important dates' });
    const registration = dates.getByRole('listitem').filter({ hasText: 'Registration expires' });
    await expect(registration).toContainText('Reminder 30 days before');
    await expect(registration).toContainText('in 4 weeks');
    // A missing date says so, and leads to where it can be added.
    const service = dates.getByRole('listitem').filter({ hasText: 'Next service due' });
    await expect(service).toContainText('Not set yet');
    await expect(service.getByRole('link', { name: /Add the date/ })).toHaveAttribute(
      'href',
      /\/edit$/,
    );

    // Details show what is filled in, with tags and custom fields as plain text.
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Registration number');
    await expect(details).toContainText('AB12 CDE');
    // A whole amount drops its cents, as on the Overview.
    await expect(details).toContainText('€21,400');
    await expect(details).not.toContainText('€21,400.00');
    await expect(details).toContainText('Tags');
    await expect(details).toContainText('car, family');
    await expect(details).toContainText('Mileage note');
    await expect(details).toContainText('42,000 km');
    await expectNoAccessibilityViolations(page);
  });

  test('a snoozed reminder shows the day it comes back, up to its date, and can be brought back', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const id = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Toyota Corolla',
      fields: { registrationExpiresOn: dayFromToday(3) },
    });
    await page.goto('/app');
    const row = comingUp(page).getByRole('listitem').filter({ hasText: 'Toyota Corolla' });
    await row.getByRole('button', { name: 'Actions for Toyota Corolla' }).click();
    await page.getByRole('menuitem', { name: 'Snooze for a week' }).click();
    await expect(row).toHaveCount(0);

    await page.goto(`/app/records/${id}`);
    // A week would pass the date, which is in three days, so the snooze ends on the date.
    await expect(page.getByText(`Snoozed until ${shortDayWording(dayFromToday(3))}`)).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'u04-record-snoozed', testInfo.project.name);

    await page
      .getByRole('button', { name: 'Bring it back: the reminder for Registration expires' })
      .click();
    await expect(page.getByText(/Snoozed until/)).toHaveCount(0);
    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: 'Noted. The reminder about Toyota Corolla is back.' }),
    ).toBeVisible();
    await page.goto('/app');
    await expect(row).toBeVisible();
  });

  test('Jump to leads to each section the page has, and only those', async ({ page }) => {
    await signUpAndEnterApp(page);
    const jump = page.getByRole('list', { name: 'Jump to' });

    // A car with nothing that costs it has no Costs card, so Jump to leaves it out.
    const bicycle = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Bicycle',
      fields: { make: 'Bianchi' },
    });
    await page.goto(`/app/records/${bicycle}`);
    await expect(jump.getByRole('link', { name: 'Details' })).toBeVisible();
    await expect(jump.getByRole('link', { name: 'Costs' })).toHaveCount(0);

    // A car with a purchase price has something it cost so far, so the card and its chip appear.
    await addCar(page);
    await expect(jump.getByRole('link')).toHaveText([
      'Important dates',
      'Details',
      'Costs',
      'Connected',
      'Files',
      'History',
    ]);

    // The cards above load as their data arrives; once they have, the page stops moving.
    await page.waitForLoadState('networkidle');
    await jump.getByRole('link', { name: 'History' }).click();
    await expect(page).toHaveURL(/#record-history$/);
    await expect(page.getByRole('region', { name: 'History' })).toBeInViewport();
    await jump.getByRole('link', { name: 'Files' }).click();
    await expect(page.getByRole('region', { name: 'Files' })).toBeInViewport();
    await expectNoAccessibilityViolations(page);
  });

  test('the Costs card shows what is expected and what it has cost, never as paid', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const carId = await addCar(page);
    const policyId = await createRecordViaApi(page, {
      typeKey: 'insurance_policy',
      title: 'Car insurance',
      // Far enough ahead that only one payment falls in the window Omniva looks at.
      fields: { cost: 41200, currency: 'EUR', renewsOn: dayFromToday(60) },
      recurrence: { rule: 'FREQ=YEARLY', isAutoRenewing: true },
    });
    await linkViaApi(page, { from: policyId, to: carId, relationship: 'costs' });
    await page.goto(`/app/records/${carId}`);

    const costs = page.getByRole('region', { name: 'Costs', exact: true });
    await expect(costs).toContainText('Expected costs are never marked as paid.');
    await expect(costs.getByRole('region', { name: 'Expected' })).toBeVisible();
    // The car's own purchase price is what it has cost so far, apart from what is expected.
    await expect(costs.getByRole('region', { name: 'So far' })).toContainText('€21,400');
    await expect(costs.getByRole('region', { name: 'So far' })).toContainText(
      'Counts Purchase price',
    );
    await expect(costs).toContainText('€412');
    await expect(costs).not.toContainText('€412.00');
    await expect(costs).toContainText(/Expected payments are those from .* up to /);
    const expected = costs.getByRole('region', { name: 'Expected' });
    await expect(expected).toContainText('Counts Car insurance');
    // Each figure has one line; what it is made of waits behind a link.
    await expect(expected.getByRole('heading', { name: 'Includes' })).toBeHidden();
    await expected.getByText('How this is worked out').click();
    await expect(expected.getByRole('heading', { name: 'Includes' })).toBeVisible();
    await expect(expected).toContainText('Car insurance: 1 projected payment');
    await expect(costs).not.toContainText(/\bpaid\b(?!\.)/);
    await expect(
      page.getByRole('list', { name: 'Jump to' }).getByRole('link', { name: 'Costs' }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);

    // The policy's own page shows its coming payment as the figure.
    await page.goto(`/app/records/${policyId}`);
    const own = page.getByRole('region', { name: 'Costs', exact: true });
    await expect(own).toContainText('€412');
    await expect(own).toContainText('· expected');
    await expectNoAccessibilityViolations(page);
  });

  test('the Connected card names each link in words and the Files card keeps its actions', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const carId = await addCar(page);
    const policyId = await createRecordViaApi(page, {
      typeKey: 'insurance_policy',
      title: 'Car insurance',
      fields: {},
    });
    await linkViaApi(page, { from: policyId, to: carId, relationship: 'covers' });
    await page.goto(`/app/records/${carId}`);

    const connected = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(connected).toContainText('Everything linked to this vehicle, in one place.');
    const row = connected.getByRole('link', { name: /Car insurance/ });
    await expect(row).toContainText('Subscriptions · covers this vehicle');
    await expect(row).toHaveAttribute('href', `/app/records/${policyId}`);

    // Removing a link is a deliberate step, kept out of the way of reading.
    await expect(connected.getByRole('button', { name: /Remove link to/ })).toHaveCount(0);
    await connected.getByRole('button', { name: 'Remove a connection' }).click();
    await connected.getByRole('button', { name: 'Remove link to Car insurance' }).click();
    await expect(page.getByText('Nothing is linked to this yet.')).toBeVisible();

    const files = page.getByRole('region', { name: 'Files', exact: true });
    await expect(files.getByLabel('Add file')).toBeAttached();
    await expect(files.getByRole('link', { name: 'Download all files as a ZIP' })).toHaveText(
      'Download all',
    );
    await expectNoAccessibilityViolations(page);
  });

  test('the item cards stay calm: each form opens on request, takes focus, and gives it back', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addCar(page);

    const cards = [
      { card: 'Maintenance and repairs', open: 'Log work done', first: 'What was done' },
      { card: 'Claims', open: 'Track a claim', first: 'What the claim is for' },
      {
        card: 'Disposing of this item',
        open: 'Sold it or got rid of it?',
        first: 'What happened to it',
      },
    ];
    for (const { card, open, first } of cards) {
      const region = page.getByRole('region', { name: card });
      await expect(region.getByRole('form')).toHaveCount(0);
      const opener = region.getByRole('button', { name: open });
      await opener.click();
      await expect(region.getByRole('form')).toBeVisible();
      await expect(region.getByLabel(first)).toBeFocused();
      await region.getByRole('button', { name: 'Cancel' }).click();
      await expect(region.getByRole('form')).toHaveCount(0);
      await expect(opener).toBeFocused();
    }
    await expectNoAccessibilityViolations(page);
  });

  test('an open Task linked to the record is marked done from Connected, and Undo reopens it', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const carId = await addCar(page);
    const taskId = await createRecordViaApi(page, {
      typeKey: 'task',
      title: 'Book the MOT',
      fields: { dueOn: dayFromToday(11) },
    });
    await linkViaApi(page, { from: taskId, to: carId, relationship: 'related_to' });
    await page.goto(`/app/records/${carId}`);

    const connected = page.getByRole('region', { name: 'Connected', exact: true });
    const row = connected.getByRole('listitem').filter({ hasText: 'Book the MOT' });
    await expect(row).toContainText(/Task · due \d{1,2} \w{3}/);
    // The title and the due date are read in full at every size: nothing is cut off.
    const meta = row.locator('[data-slot="record-row"] span').filter({ hasText: /^Task · due / });
    await expect(meta).toHaveText(/^Task · due \d{1,2} \w{3}( \d{4})? · .+/);
    const isCut = (locator: typeof meta) =>
      locator.evaluate(
        (element) =>
          element.scrollWidth > element.clientWidth ||
          element.scrollHeight > element.clientHeight ||
          getComputedStyle(element).webkitLineClamp !== 'none',
      );
    expect(await isCut(meta)).toBe(false);
    const title = row
      .locator('[data-slot="record-row"] span')
      .filter({ hasText: /^Book the MOT$/ });
    expect(await isCut(title)).toBe(false);
    // Mark done is a row action: it sits inside the Task's row, under the text when the row is
    // narrow and at its right-hand end when there is room.
    const markDone = row.getByRole('button', { name: 'Mark done: Book the MOT' });
    const rowBox = await row.getByRole('link').boundingBox();
    const buttonBox = await markDone.boundingBox();
    if (rowBox === null || buttonBox === null)
      throw new Error('The row or its button is not shown');
    expect(buttonBox.x).toBeGreaterThanOrEqual(rowBox.x);
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
    expect(buttonBox.y).toBeGreaterThanOrEqual(rowBox.y);
    expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height);
    // It never covers the text: it is under it, or beside it.
    const metaBox = await meta.boundingBox();
    if (metaBox === null) throw new Error('The due date is not shown');
    expect(
      buttonBox.y >= metaBox.y + metaBox.height || buttonBox.x >= metaBox.x + metaBox.width,
    ).toBe(true);
    await keepScreenshot(page, 'record-connected-task', testInfo.project.name);
    await markDone.click();

    const toast = page.getByRole('listitem').filter({ hasText: 'Marked done: Book the MOT' });
    await expect(toast).toBeVisible();
    await expect(row).toContainText('Task · done');
    await expect(row.getByRole('button', { name: /Mark done/ })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toContainText(/Task · due/);
    await expect(row.getByRole('button', { name: 'Mark done: Book the MOT' })).toBeVisible();
  });

  test('every card can be reached and used from the keyboard', async ({ page }) => {
    await signUpAndEnterApp(page);
    const carId = await addCar(page);
    const policyId = await createRecordViaApi(page, {
      typeKey: 'insurance_policy',
      title: 'Car insurance',
      fields: {},
    });
    await linkViaApi(page, { from: policyId, to: carId, relationship: 'covers' });
    await page.goto(`/app/records/${carId}`);

    // A Jump to chip is a link: Enter takes the keyboard to the card.
    const jump = page.getByRole('list', { name: 'Jump to' });
    await jump.getByRole('link', { name: 'History' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#record-history$/);

    // Removing a connection is a button the keyboard can press, and it says it is pressed.
    const removeMode = page.getByRole('button', { name: 'Remove a connection' });
    await removeMode.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Done removing' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'Remove link to Car insurance' })).toBeVisible();

    // "Add file" is a picker the keyboard can reach, and its ring shows where it is.
    await page.getByLabel('Add file').focus();
    await expect(page.locator('label', { hasText: 'Add file' })).toHaveCSS(
      'outline-style',
      'solid',
    );
    await expectNoAccessibilityViolations(page);
  });

  test('History offers Undo on what Omniva changed, and says politely when it can no longer be undone', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addCar(page);

    // The browser journeys cannot make Omniva roll a date on, so the real newest entry is told
    // to be Omniva's undoable change; the history, its Undo and the toasts are the real ones.
    let undone = false;
    await page.route(/\/v1\/workspaces\/[^/]+\/records\/[^/]+\/history$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { entries: Record<string, unknown>[] };
      const newest = body.entries.at(-1);
      if (newest !== undefined && !undone) {
        Object.assign(newest, {
          action: 'rolled_forward',
          actorUserId: null,
          automaticChangeId: 'automatic-change-1',
          isUndoable: true,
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

    await page.reload();
    const history = page.getByRole('list', { name: 'History' });
    await expect(history).toContainText('Renewal date moved on by Omniva');
    // Only Omniva's own changes can be undone.
    await expect(history.getByRole('button', { name: /Undo/ })).toHaveCount(1);
    await expectNoAccessibilityViolations(page);

    const undo = history.getByRole('button', { name: 'Undo: Renewal date moved on' });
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
      page.getByRole('status').filter({ hasText: 'Undone: Renewal date moved on' }),
    ).toBeVisible();
    await expect(history.getByRole('button', { name: /Undo/ })).toHaveCount(0);
  });

  test('History lists a changed reminder and a changed cycle, and offers no Undo on a change that is already undone', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addCar(page);

    // The wording is the page's own; the API's answer is told what the Seam 1 tests prove it
    // gives: the reminder and cycle changes, and an undone change that is no longer undoable.
    await page.route(/\/v1\/workspaces\/[^/]+\/records\/[^/]+\/history$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { entries: Record<string, unknown>[] };
      const newest = body.entries.at(-1);
      if (newest !== undefined) {
        Object.assign(newest, {
          action: 'updated',
          changes: [
            { field: 'reminderRules.registrationExpiresOn', before: 30, after: 3 },
            { field: 'recurrence', before: null, after: 'FREQ=MONTHLY;INTERVAL=1' },
          ],
        });
      }
      body.entries.push({
        id: 'rolled',
        action: 'rolled_forward',
        actorUserId: null,
        occurredAt: new Date().toISOString(),
        automaticChangeId: 'automatic-change-2',
        isUndoable: false,
        changes: [],
      });
      await route.fulfill({ response, json: body });
    });

    await page.reload();
    const history = page.getByRole('list', { name: 'History' });
    await expect(history).toContainText(
      'Reminder for Registration expires: 30 days before → 3 days before',
    );
    await expect(history).toContainText('How often it renews: none → monthly');
    await expect(history).toContainText('Renewal date moved on by Omniva');
    await expect(history.getByRole('button', { name: /Undo/ })).toHaveCount(0);
    await keepScreenshot(page, 'history-changes', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
  });
});

test.describe('deleting a record', () => {
  async function addCarWithInsurance(page: Page): Promise<{ carId: string; policyId: string }> {
    const carId = await addCar(page);
    const policyId = await createRecordViaApi(page, {
      typeKey: 'insurance_policy',
      title: 'Car insurance',
      fields: {},
    });
    await linkViaApi(page, { from: policyId, to: carId, relationship: 'covers' });
    await page.goto(`/app/records/${carId}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Toyota Corolla');
    return { carId, policyId };
  }

  test('a user sees what goes with a record, keeps it by choosing so, then deletes it for good while the linked record stays', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const { carId, policyId } = await addCarWithInsurance(page);

    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete “Toyota Corolla”?' });
    await expect(dialog).toContainText('Links are removed; the other records stay.');
    await expect(dialog).toContainText('cannot be undone');
    await expect(dialog).toContainText('Archive it instead');
    await expect(dialog).toContainText('Exports you made before are ended');
    const links = dialog.getByRole('list', { name: 'Links that will be removed' });
    await expect(links.getByRole('listitem')).toHaveCount(1);
    await expect(links).toContainText('Car insurance');
    await keepScreenshot(page, 'delete-record-dialog', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    // Escape keeps the record.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeFocused();

    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByRole('button', { name: 'Delete for good' }).click();

    await expect(page).toHaveURL(/\/app\/assets$/);
    await expect(
      page.getByRole('status').filter({ hasText: 'Toyota Corolla was deleted.' }),
    ).toBeVisible();
    await page.goto(`/app/records/${carId}`);
    await expect(page.getByText('This record isn’t here.')).toBeVisible();
    // The record at the other end of the link stays, and the link is gone.
    await page.goto(`/app/records/${policyId}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');
    await expect(page.getByRole('region', { name: 'Connected', exact: true })).not.toContainText(
      'Toyota Corolla',
    );
  });

  test('a link made since the user looked is shown first, and nothing is deleted until they say so again', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const { carId } = await addCarWithInsurance(page);
    const taskId = await createRecordViaApi(page, {
      typeKey: 'task',
      title: 'Book the MOT',
      fields: { dueOn: dayFromToday(11) },
    });

    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete “Toyota Corolla”?' });
    const links = dialog.getByRole('list', { name: 'Links that will be removed' });
    await expect(links.getByRole('listitem')).toHaveCount(1);

    // Another device links the task while the dialog is open.
    await linkViaApi(page, { from: taskId, to: carId, relationship: 'related_to' });
    await dialog.getByRole('button', { name: 'Delete for good' }).click();

    await expect(dialog.getByRole('alert')).toContainText('links changed since you looked');
    await expect(links.getByRole('listitem')).toHaveCount(2);
    await expect(links).toContainText('Book the MOT');
    await keepScreenshot(page, 'delete-record-links-changed', testInfo.project.name);
    await expect(page).toHaveURL(new RegExp(`/app/records/${carId}$`));
    await expectNoAccessibilityViolations(page);

    await dialog.getByRole('button', { name: 'Delete for good' }).click();
    await expect(page).toHaveURL(/\/app\/assets$/);
  });

  test('a record with no links says so, and Me cannot be deleted', async ({ page }) => {
    await signUpAndEnterApp(page);
    const loneId = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Old bicycle',
      fields: {},
    });
    await page.goto(`/app/records/${loneId}`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Nothing is linked to it.');
    await page.keyboard.press('Escape');

    const meId = await page.evaluate(async (api) => {
      const response = await fetch(`${api}/v1/session`, { credentials: 'include' });
      return ((await response.json()) as { personalWorkspace: { mePersonId: string } })
        .personalWorkspace.mePersonId;
    }, API_URL);
    await page.goto(`/app/records/${meId}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Archive' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  });
});
