import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { addInArea } from './support/area';
import { openAppLink } from './support/app-nav';
import { dayFromToday } from './support/days';
import { expectItemsWithin, expectNoSidewaysScroll } from './support/layout';
import { createRecordViaApi } from './support/records-api';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

const AREA = 'Subscriptions & Services';

/** A subscription, with whatever the journey wants it to hold. */
async function addSubscription(
  page: Page,
  name: string,
  { cost, renewsIn }: { cost?: string; renewsIn?: number },
): Promise<void> {
  await openAppLink(page, AREA);
  await addInArea(page, 'Add a subscription');
  await page.getByLabel('Name').fill(name);
  if (cost !== undefined) {
    await page.getByLabel('Cost').fill(cost);
    await page.getByLabel('Currency').fill('EUR');
  }
  if (renewsIn !== undefined) {
    await page.getByLabel('Next renewal').fill(dayFromToday(renewsIn));
    await page.getByRole('radio', { name: 'Month' }).click();
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

function allSubscriptions(page: Page) {
  return page.getByRole('region', { name: 'All subscriptions' });
}

test.describe('an area list', () => {
  test('a user sees each subscription with its next date, price per cycle and reminder, narrows them, and finds the archived ones', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, AREA);
    // Nothing yet: the area says what goes here and offers one way to start.
    await expect(page.getByText('Nothing here yet.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Show archived' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await addSubscription(page, 'Spotify', { cost: '17.99', renewsIn: 30 });
    await addSubscription(page, 'Gym membership', { cost: '39', renewsIn: 2 });
    await addSubscription(page, 'The Guardian', {});
    await openAppLink(page, AREA);

    // The head: the area's full name, how many, and the New… button.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(AREA);
    await expect(page.getByText('3 subscriptions')).toBeVisible();
    await expect(page.getByRole('button', { name: 'New…', exact: true })).toBeVisible();

    // Rows come by next date, undated last, each with what matters in words.
    const rows = allSubscriptions(page).getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Gym membership');
    await expect(rows.nth(0)).toContainText('€39 every month');
    await expect(rows.nth(0)).toContainText('Reminder 3 days before');
    await expect(rows.nth(0)).toContainText('in 2 days');
    await expect(rows.nth(0)).toContainText('Soon');
    await expect(rows.nth(1)).toContainText('Spotify');
    await expect(rows.nth(1)).toContainText('€17.99 every month');
    await expect(rows.nth(1)).toContainText('Later');
    await expect(rows.nth(2)).toContainText('The Guardian');
    await expect(rows.nth(2)).toContainText('No renewal date yet');

    // The summary points at the next renewal, with money as expected.
    // Gym is what Decide soon asks about, so Next renewal is the one after it.
    const next = page.getByRole('region', { name: /^Spotify, / });
    await expect(next).toContainText('Next renewal');
    await expect(next).toContainText('€17.99 expected');
    const decide = page.getByRole('region', { name: 'Gym membership: keep or cancel?' });
    await expect(decide.getByRole('link', { name: 'Answer now' })).toHaveAttribute('href', '/app');
    await expectNoAccessibilityViolations(page);

    // The filter narrows as you type.
    await page.getByLabel('Filter subscriptions').fill('spot');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Spotify');
    await page.getByLabel('Filter subscriptions').fill('zzz');
    await expect(page.getByText('Nothing matches “zzz”.')).toBeVisible();
    await page.getByLabel('Filter subscriptions').fill('');
    await expect(rows).toHaveCount(3);

    // A row leads to its record; archiving it moves it to Archived, with a count in the head.
    await rows.nth(2).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Guardian');
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    await openAppLink(page, AREA);
    await expect(page.getByText('2 subscriptions')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Archived (1)', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Show archived (1)' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Archived');
    await expect(page.getByRole('link', { name: 'The Guardian' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('link', { name: `Back to ${AREA}` }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(AREA);
  });

  test('keeps an area page inside the screen when titles are long', async ({ page }) => {
    test.setTimeout(90_000);
    await signUpAndEnterApp(page);
    const titles = [
      'Annual household contents and personal possessions insurance with the extended cover',
      'Streaming service family plan with every extra channel and the sports package',
      'Gym membership with the pool, the classes and the personal training sessions',
    ];
    for (const [index, title] of titles.entries()) {
      await createRecordViaApi(page, {
        typeKey: 'subscription',
        title,
        fields: { cost: 1099, currency: 'EUR', renewsOn: dayFromToday(3 + index * 20) },
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      });
    }
    await openAppLink(page, AREA);
    const list = allSubscriptions(page);
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expectNoSidewaysScroll(page);
    await expectItemsWithin(page.locator('[data-slot="section-card"]'), page.getByRole('main'));
    await expectItemsWithin(list.getByRole('link'), list);
  });

  test('keeps the other area pages inside the screen when titles are long', async ({ page }) => {
    test.setTimeout(120_000);
    await signUpAndEnterApp(page);
    const long =
      'A very long name that goes on and on past what a tablet screen can hold in one line';
    const made = [
      { area: 'assets', typeKey: 'vehicle', fields: { serviceDueOn: dayFromToday(5) } },
      { area: 'productivity', typeKey: 'task', fields: { dueOn: dayFromToday(5) } },
      { area: 'documents', typeKey: 'contract', fields: { endsOn: dayFromToday(30) } },
    ];
    for (const { typeKey, fields } of made) {
      await createRecordViaApi(page, { typeKey, title: `${long} (${typeKey})`, fields });
    }
    for (const { area } of made) {
      await page.goto(`/app/${area}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: new RegExp(long) })).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
  });

  test('a subscription being cancelled shows as ending, with the day it ends', async ({ page }) => {
    await signUpAndEnterApp(page);
    await addSubscription(page, 'iCloud+', { cost: '12', renewsIn: 60 });
    await addSubscription(page, 'The Guardian', {});
    await addSubscription(page, 'Adobe Creative Cloud', { cost: '24', renewsIn: 40 });
    await page
      .getByRole('region', { name: 'Cancel this' })
      .getByRole('button', { name: 'Start cancelling' })
      .click();
    await expect(page.getByText('Subscription · Ending')).toBeVisible();

    await openAppLink(page, AREA);
    // Going-on subscriptions come first by date, then the one being cancelled, then the undated.
    const rows = allSubscriptions(page).getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('iCloud+');
    // The tile shows the title's first letter as typed.
    await expect(rows.nth(0).locator('[data-slot="area-tile"]')).toHaveText('i');
    await expect(rows.nth(2)).toContainText('The Guardian');
    const row = rows.nth(1);
    await expect(row).toContainText('€24 every month · cancellation started');
    await expect(row).toContainText('ends ');
    await expect(row.getByText('Ending', { exact: true })).toBeVisible();
    // Ending is not a renewal to look forward to: the next renewal is iCloud+.
    await expect(page.getByRole('region', { name: /^iCloud\+, / })).toContainText('Next renewal');
  });
});

test.describe('an ended subscription in the list', () => {
  test('shows no reminder once it has ended, where a going-on one still does', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addSubscription(page, 'iCloud+', { cost: '12', renewsIn: 60 });
    await addSubscription(page, 'Adobe Creative Cloud', { cost: '24', renewsIn: 40 });
    const cancel = page.getByRole('region', { name: 'Cancel this' });
    await cancel.getByRole('button', { name: 'Start cancelling' }).click();
    await cancel.getByRole('button', { name: 'Yes, it has ended' }).click();
    await expect(cancel).toContainText('This has ended.');

    await openAppLink(page, AREA);
    const rows = allSubscriptions(page).getByRole('listitem');
    await expect(rows.filter({ hasText: 'iCloud+' })).toContainText('Reminder');
    const ended = rows.filter({ hasText: 'Adobe Creative Cloud' });
    await expect(ended).toBeVisible();
    await expect(ended).not.toContainText('Reminder');
    await expect(ended).not.toContainText('No reminder');
    await keepScreenshot(page, 'ended-subscription', testInfo.project.name);
  });

  test('shows no reminder once it has expired either, as the API counts it no longer in force', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addSubscription(page, 'Old gym', { cost: '30', renewsIn: 20 });
    await page.route(/\/v1\/workspaces\/[^/]+\/records(\?|$)/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { records: { lifecycleState: string | null }[] };
      await route.fulfill({
        response,
        json: {
          records: body.records.map((record) => ({ ...record, lifecycleState: 'expired' })),
        },
      });
    });

    await openAppLink(page, AREA);
    const row = allSubscriptions(page).getByRole('listitem').filter({ hasText: 'Old gym' });
    await expect(row).toBeVisible();
    await expect(row).not.toContainText('Reminder');
  });
});

test.describe('the area lists of other areas', () => {
  test('People list Me first, and Documents keep their smart views beside the New… menu', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Social & Relationships');
    await addInArea(page, 'Add a person');
    await page.getByLabel('Name').fill('Ana');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana');
    await openAppLink(page, 'Social & Relationships');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Social & Relationships');
    const people = page.getByRole('region', { name: 'All people' }).getByRole('listitem');
    await expect(people).toHaveCount(2);
    await expect(people.first()).toContainText('Me');
    await expect(people.last()).toContainText('Ana');
    await expectNoAccessibilityViolations(page);

    await openAppLink(page, 'Documents & Files');
    await addInArea(page, 'Add a passport');
    await page.getByLabel('Name').fill('My passport');
    await page.getByLabel('Expires on').fill(dayFromToday(30));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My passport');
    await openAppLink(page, 'Documents & Files');
    const views = page.getByRole('group', { name: 'Smart views' });
    await expect(views.getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await views.getByRole('button', { name: 'Expiring soon' }).click();
    await expect(views.getByRole('button', { name: 'Expiring soon' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const row = page.getByRole('region', { name: 'All documents' }).getByRole('listitem');
    await expect(row).toContainText('My passport');
    await expect(row).toContainText('Later');
    await expectNoAccessibilityViolations(page);
  });
});
